import { httpService } from '../http.service.js'

// Client for the situation network's board (botmarket-backend api/situation; docs/design/situation-network.md §11.6).
// ALLOW-LISTED users only: for anyone else every route is a 404, and `access()` says false. The reads THROW on failure —
// the panel says "couldn't load" rather than show an empty network.

const BASE = 'api/situation'

export const situationService = { access, getLatest, getRun, getNodeHistory, getScorecard, override, reopen, runStatus, runNow, getThemes, getCompanies, getFlags, scenario }

/** The network's own flags of the latest week → `{ as_of, flags: [{ kind, line, … }] }`. */
async function getFlags() {
    return httpService.get(`${BASE}/flags`)
}

/** One answer taken as happened, scored again → `{ chain, watch, moved, companies, branch }` (kept per run). */
async function scenario(node_id, option) {
    return httpService.post(`${BASE}/scenario`, { node_id, option })
}

/** May this user see the board? → true / false (a 404 or any failure is false). */
async function access() {
    try { return Boolean((await httpService.get(`${BASE}/access`))?.ok) } catch { return false }
}

/** The latest complete run, whole: `{ run, state, nodes, links, dropped, industries, outside, runs, canOverride }`. */
async function getLatest() {
    return httpService.get(BASE)
}

/** One run, whole. */
async function getRun(id) {
    return httpService.get(`${BASE}/runs/${encodeURIComponent(id)}`)
}

/** One node's numbers run by run → `[{ run_id, as_of, kind, status, set_by, options: [{ key, label, p }] }]`. */
async function getNodeHistory(id) {
    return (await httpService.get(`${BASE}/nodes/${encodeURIComponent(id)}/history`))?.history ?? []
}

/** Every theme (proposed, live, dropped) with its members and evidence. */
async function getThemes() {
    return httpService.get(`${BASE}/themes`)
}

/** The company parts open or still running (layers §8.6) → `{ parts: [{ key, kind, source, status, why, companies, questions }] }`. */
async function getCompanies() {
    return httpService.get(`${BASE}/companies`)
}

/** The forward test against its declared rule. */
async function getScorecard() {
    return httpService.get(`${BASE}/scorecard`)
}

/** Roy's numbers for one node (`{ option: number }`) → a new run. Admin only. */
/** Roy reopens a wrong answer, saying why (admin only): a new run has the question open again. */
async function reopen(id, reason) {
    return httpService.post(`${BASE}/nodes/${encodeURIComponent(id)}/reopen`, { reason })
}

async function override(id, p) {
    return httpService.post(`${BASE}/nodes/${encodeURIComponent(id)}/override`, { p })
}

/** What runs now, and the last run by hand → `{ running, last }`. Admin only. */
async function runStatus() {
    return httpService.get(`${BASE}/run`)
}

/** Start a run now: 'build' or 'weekly'. Answers once it has STARTED. Admin only. */
async function runNow(kind) {
    return httpService.post(`${BASE}/run`, { kind })
}
