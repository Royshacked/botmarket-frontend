import { makeEntityApi } from '../entityApi'
import { httpService } from '../http.service'

// Mentor: CRUD for its artifact — a "setup". (The build conversation is a session turn since unified-chat 8e; its SSE
// stream went with the panel.)
//
// Transport is the shared entityApi; what stays here is Mentor's own judgment. Two things differ
// from the call flow and both are deliberate:
//   • no phases at all — Mentor's contract is invariants, not steps, so there is no `<phase>` tag
//     and no numbered headings. Progress rides on `coverage` instead (cumulative, order-free).
//   • Generate and Arm are SEPARATE. A generated setup sits at 'waiting' and is NOT monitored;
//     arming is what starts Talos spending price fetches and assessments on it.

const api = makeEntityApi({ base: 'api/setups', changeEvent: 'mentor-setups-changed' })
export const SETUPS_CHANGED = api.changeEvent

export const mentorService = {
    hydrateBlueprint,
    validateSetup,
    shareSetup,
    listSetups,
    getSetup,
    getSetupJournal,
    armSetup,
    disarmSetup,
    disarmRestingEntry,
    actOnSetup,
    deleteSetup,
    previewFromHouse,
    confirmFromHouse,
    answerHouseChange,
}

// ── A SETUP FROM THE HOUSE'S PLAN (backend setup.fromHouse.js — network-ui.md 7, 8, 9) ──

/** The house's plan (`plan`: a horizon's key, or 'combined') sized to `sizing` `{ unit, value }` → `{ setups, group,
 *  readiness, problems }`. Reads only. */
function previewFromHouse({ symbol, plan, sizing = null, accounts = [] }) {
    return httpService.post('api/setups/from-house', { symbol, plan, sizing, accounts })
}

/** Saves it (the combined plan's parts together) → what Generate answers. */
async function confirmFromHouse({ symbol, plan, sizing, accounts, mainAccountId = null }) {
    const out = await httpService.post('api/setups/from-house/confirm', { symbol, plan, sizing, accounts, mainAccountId })
    window.dispatchEvent(new Event(SETUPS_CHANGED))
    return out
}

/** The answer to the card when the house's plan behind a setup changed or was retired: `confirm` | `dismiss`. */
async function answerHouseChange(id, action, { accounts = [], mainAccountId = null } = {}) {
    const out = await httpService.post(`api/setups/${id}/house`, { action, accounts, mainAccountId })
    window.dispatchEvent(new Event(SETUPS_CHANGED))
    return out
}

/**
 * Open a plan SOMEONE ELSE drew — the recipient side of a shared setup. The server normalises the
 * blueprint through the SAME path a Mentor emit takes and answers in the SAME shape a turn's `done`
 * does ({ setup, readiness }), so the panel applies it with no second branch.
 *
 * `problems` is what was sent and did not survive the read — an unreadable price, an unknown lens,
 * a blueprint from a newer app. SHOW IT. Silently dropping two of four levels hands the user a
 * different trade wearing the same name, and this is the only moment they could notice.
 *
 * Never writes. A blueprint carries no size by construction, so what comes back is always short of
 * ready by at least the quantity — that is the point of the flow, not a failure of it.
 */
function hydrateBlueprint(blueprint = null, accounts = []) {
    return api.post('/blueprint', { blueprint, accounts })
}

/**
 * The Generate gate for a draft, asked outside a turn — and, for a Mentor draft, the build gate open
 * on its ledger. What a REOPENED conversation needs before the user has said anything: without it the
 * button sat dark with nothing to say and no gate card was up to press (driven live, 2026-10-01).
 *
 * Read-only. Not `api.post`, which broadcasts SETUPS_CHANGED after every write — nothing was written.
 */
function validateSetup(setup, accounts = []) {
    return httpService.post('api/setups/validate', { setup, accounts })
}

/**
 * Send one of my setups into a social-chat DM as a `setup_shared` card. Answers the posted chat
 * message, so the caller appends it exactly as it appends a text send. What travels is decided on
 * the server (the plan, never the size) — the client only names the setup and the conversation.
 */
function shareSetup(id, conversationId, note = null) {
    // Not `api.post`: that broadcasts SETUPS_CHANGED after every write, and a share writes a chat
    // message, not a setup — the lists have nothing to reload.
    return httpService.post(`api/setups/${id}/share`, { conversationId, note })
}

// Generate / Generate-all / Update and the progressive chat-state save were Mentor's panel's calls. Mentor commits
// through its session actions (useSession.commit → /api/sessions/:id/act) — the routes went in phase 9 (2026-10-20).

function listSetups(status = null) { return api.list(status ? { status } : undefined) }

/** One setup. The journal is NOT on it any more — see getSetupJournal. */
function getSetup(id) { return api.get(id) }

/**
 * One page of Talos's journal, newest first (`GET /api/setups/:id/journal`). `before` / `beforeId`
 * are the `at` and `id` of the oldest row already shown — the cursor for the next page. [] on failure.
 */
async function getSetupJournal(id, { before = null, beforeId = null, limit = 50 } = {}) {
    const q = new URLSearchParams({ limit: String(limit), ...(before ? { before } : {}), ...(before && beforeId ? { beforeId } : {}) })
    return (await api.getPath(`/${encodeURIComponent(id)}/journal?${q}`)) ?? []
}

/**
 * Arm: 'waiting' → 'looking'. This is the real gate — the server re-runs the full readiness check,
 * so a setup whose broker disconnected after Generate is refused here rather than polled forever.
 * The rejection reason comes back as `cannot_arm_<reason>`; surface it, don't swallow it.
 */
function armSetup(id) { return api.patch(id, { status: 'looking' }) }

/**
 * Disarm a WATCHED setup: back to 'waiting'. Talos stops watching; the setup is kept. Nothing exists
 * at the broker on this rung, so a status patch is the whole of it.
 */
function disarmSetup(id) { return api.patch(id, { status: 'waiting' }) }

/**
 * Disarm a setup whose LIMIT ENTRY IS RESTING AT THE BROKER (`hit` + entry_mode 'limit').
 *
 * A different act, and it needs its own route because a status patch cannot do it: there is a working
 * order out there, and dropping the document to 'waiting' would leave that order live with nothing
 * tracking it — it fills later and the reconciler finds no entity for the fill. This cancels the
 * order first, then resets the setup.
 *
 * The route has existed since the backend's §3 review and had no caller, because the UI offered no
 * button at all on this rung: a user with a resting limit entry could only wait for expiry or a
 * validity breach. Refuses `not_a_pending_limit` for anything else.
 */
function disarmRestingEntry(id) { return api.post(`${id}/disarm`, {}) }

/**
 * Act on Talos's in-position management card: accept the pending proposal (`move_stop` |
 * `take_partial` | `exit_now`) or `dismiss` it and keep the position running.
 *
 * `add_leg` is NOT an action here — Talos parks that leg as a pending ORDER, so it is taken by
 * confirming the order like any other entry. The server answers `confirm_order` if asked, rather
 * than placing the size a second time.
 */
function actOnSetup(id, action) { return api.post(`/${encodeURIComponent(id)}/action`, { action }) }

/** Delete. A live position is delete-locked server-side (409-ish `in_position`). */
function deleteSetup(id) { return api.remove(id) }
