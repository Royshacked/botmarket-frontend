import { useCallback, useEffect, useReducer, useRef } from 'react'
import { chatWsService } from '../services/chat/chatWs.service'
import { sessionService, announceCommitted } from '../services/session/session.service.remote'
import { sessionReducer, emptySession, SESSION_EVENTS } from '../services/session/sessionReducer.js'
import { newTurnId, stopTurn } from '../services/turn.service'
import { apiError } from '../services/http.service'
import { openChart, closeChart } from '../services/chartSurface.service'

// How long a press made before the session has loaded waits for it (a card or a calendar row clicked as the page
// opens) — then it answers as not open, rather than hanging.
const READY_MS = 10000

/**
 * The user's live session in one scope — the unified chat's ONE client (plan phase 7, J6).
 *
 * Loads the active session, then keeps it in step from the chat socket: a `session_sync` (with the last
 * seq we hold) on load and on every `connected`, so a reconnect replays exactly what it missed. Turns are
 * posted and stream back on the socket; Stop is the shared turn stop; a decision tap is `choose`. There is
 * no per-desk continue — a stopped turn is just a turn, and the next message is the next turn.
 *
 * The socket is connected by the app header (useChatWs); this only listens and sends.
 *
 * @param {'main'|'strategy'} [scope]
 * @param {{ ws?: object, api?: object }} [deps]  test seams
 */
// The builders — a chart frame from one working behind the user is never docked in the chat (step 10).
const BUILDERS = new Set(['mentor', 'portfolio', 'analyst', 'forecast'])

export function useSession(scope = 'main', { ws = chatWsService, api = sessionService } = {}) {
    const [state, dispatch] = useReducer(sessionReducer, { ...emptySession, scope })
    const ref = useRef(state)
    ref.current = state

    const sync = useCallback(() => {
        const s = ref.current
        if (s.sessionId) ws.send('session_sync', { sessionId: s.sessionId, afterSeq: s.lastSeq })
    }, [ws])

    const load = useCallback(async (fetch) => {
        try {
            const session = await fetch()
            dispatch({ type: 'load', session })
        } catch (err) {
            dispatch({ type: 'loadFailed', message: apiError(err, 'Could not open the chat') })
        }
    }, [])

    useEffect(() => { load(() => api.getActive(scope)) }, [api, scope, load])

    // A new session id (first load, New session, another tab archived ours) → replay from the start.
    useEffect(() => { if (state.sessionId) sync() }, [state.sessionId, sync])

    // EARLY PRESSES WAIT FOR THE SESSION (phase 8b bug hunt #2). A doorway can fire before the active session has
    // loaded — a card, a calendar row, a pencil clicked as the page opens — and used to be dropped without a word
    // (a turn) or refused as "not open" (a reopen). Each call waits for the session id instead, up to READY_MS.
    const waiters = useRef([])
    useEffect(() => { if (state.sessionId) waiters.current.splice(0).forEach(done => done(true)) }, [state.sessionId])
    // A load that failed answers the waiting presses now, not after READY_MS (phase 8b CR).
    useEffect(() => { if (state.loadError) waiters.current.splice(0).forEach(done => done(false)) }, [state.loadError])
    const ready = useCallback(() => {
        if (ref.current.sessionId) return Promise.resolve(true)
        if (ref.current.loadError) return Promise.resolve(false)
        return new Promise(resolve => {
            const done = (ok) => { clearTimeout(timer); resolve(ok) }
            const timer = setTimeout(() => { waiters.current = waiters.current.filter(w => w !== done); resolve(false) }, READY_MS)
            waiters.current.push(done)
        })
    }, [])
    useEffect(() => () => { waiters.current.splice(0).forEach(done => done(false)) }, [])

    // Archived elsewhere (another tab pressed New) → follow it to the session that replaced it.
    // A desk's GO commits on the server and ends the session the same way (Mentor's trade, Atlas's book — no press
    // here to announce it): the lists re-read now rather than at their next poll (the drive, 2026-11-18).
    // Either way it is another conversation: the docked chart was the last one's (CR 2026-11-18 — New and resume closed it,
    // this path did not). Mentor's trade chart is a timeline row, not the dock, and stays with its session.
    useEffect(() => {
        if (state.status !== 'archived' || !state.next) return
        announceCommitted()
        closeChart()
        load(() => api.getActive(scope))
    }, [state.status, state.next, api, scope, load])

    useEffect(() => {
        const handlers = SESSION_EVENTS.map(event => [event, (data) => {
            // A chart the user asked for docks above the input — the shared chart surface, not a row. Never one a builder
            // draws while it works in the background (modes-and-builders.md step 10 — it covered the summary): its chart is
            // the summary's.
            const behindTheUser = BUILDERS.has(data?.agent) && (ref.current.floor ?? 'axl') !== data.agent
            if (event === 'session_delta' && data?.type === 'chart' && data.data?.live && data.sessionId === ref.current.sessionId && !behindTheUser) openChart(data.data)
            dispatch({ type: event, data })
        }])
        handlers.forEach(([e, h]) => ws.on(e, h))
        ws.on('connected', sync)
        return () => {
            handlers.forEach(([e, h]) => ws.off(e, h))
            ws.off('connected', sync)
        }
    }, [ws, sync])

    /** Post a turn. `agent` null → whoever holds the floor answers. `extras`: ops, seed, accounts, mainAccountId, brief. */
    const post = useCallback(async (sessionId, floor, text, { agent = null, ...extras } = {}) => {
        const turnId = newTurnId()
        dispatch({ type: 'sending', turnId, agent: agent ?? floor ?? 'axl', text: String(text).trim() })
        try {
            await api.turn(sessionId, { text, agent, turnId, ...extras })
            dispatch({ type: 'accepted', turnId })
            return true
        } catch (err) {
            dispatch({ type: 'sendFailed', turnId, message: apiError(err, 'That message did not go through') })
            return false
        }
    }, [api])

    const send = useCallback(async (text, opts = {}) => {
        if (!String(text ?? '').trim() || !(await ready())) return false
        return post(ref.current.sessionId, ref.current.floor, text, opts)
    }, [post, ready])

    /**
     * History's resume (Roy, 2026-10-19): a past session becomes the live one — the live one is put away as "New session"
     * puts it — and `text`, when given, is its next turn. Posted to the resumed id directly: `ref` catches up only on the
     * next render. @returns {Promise<string|null>} an error to show, or null
     */
    const resume = useCallback(async (sessionId, text = '', opts = {}) => {
        let session
        try { session = await api.resume(sessionId) }
        catch (err) { return apiError(err, 'Could not pick that session back up') }
        dispatch({ type: 'load', session })
        // Another conversation: the chart docked over the last one is not this one's (the drive, 2026-11-17).
        closeChart()
        if (String(text ?? '').trim()) await post(session.sessionId, session.floor, text, opts)
        return null
    }, [api, post])

    const stop = useCallback(() => stopTurn(ref.current.live?.turnId), [])
    /** Take back a message that is still waiting behind another turn (the server cancels it unrun). */
    const cancelQueued = useCallback(() => stopTurn(ref.current.queuedTurn?.turnId), [])

    /** A tap on a decision card. @returns {Promise<string|null>} an error to show, or null */
    const choose = useCallback(async (choice) => {
        try { await api.continue(ref.current.sessionId, choice); return null }
        catch (err) { return apiError(err, 'That choice is not open any more') }
    }, [api])


    // ── A desk's surface: commits, hand edits, reopening (plan phase 8b; the contract is backend plan §10.2) ──
    //
    // Every press names the agent's REVISION the user was looking at, read here at press time. The answer's revision
    // (or a stale_state's current one) is folded straight in, so the next press does not wait on the socket frame.
    // Outcomes are VALUES, never throws: `{ ok: true, result }` or `{ ok: false, reason, message, extra, status }` —
    // the surface says the refusal in its own words, and the busy ask reads `reason` and `extra`.
    //
    // A STALE refusal also asks the socket for a replay (phase 8b bug hunt #1): the refusal means the state on screen
    // is not the server's — a frame was late or lost — and the press after it must be made on what the user can SEE,
    // not on the revision alone. The replay brings the agents' states with it, and the surface redraws.
    const _outcome = useCallback((agent, err, fallback) => {
        const data = err?.response?.data ?? {}
        if (data.reason === 'stale_state') {
            if (agent && Number.isInteger(data.rev)) dispatch({ type: 'rev', agent, rev: data.rev })
            sync()
        }
        // The words are `message`; everything past the reason is the refusal's extra (avoid names, failures, the rev).
        const { error: _e, reason, ...extra } = data
        return { ok: false, reason: reason ?? null, message: apiError(err, fallback), extra, status: err?.response?.status ?? null }
    }, [sync])

    // A fresh session starts with an empty chat — and no chart docked over it from the last conversation (the drive,
    // 2026-11-17: the dock carried over into an empty session).
    // REFUSED while a builder's build is open (M20, Roy 2026-12-02 — `build_open`, the builder in `extra.agent`): the chat
    // stays as it is and the outcome says why; any other failure is the load's, as before. @returns {Promise<object>} an outcome
    const startNew = useCallback(async () => {
        let session
        try { session = await api.startNew(scope) }
        catch (err) {
            if (err?.response?.data?.reason === 'build_open') return _outcome(null, err, 'Finish the open build first')
            dispatch({ type: 'loadFailed', message: apiError(err, 'Could not open the chat') })
            return { ok: false, reason: null, message: apiError(err, 'Could not open the chat'), extra: {} }
        }
        closeChart()
        dispatch({ type: 'load', session })
        return { ok: true, result: session }
    }, [api, scope, _outcome])

    /** A desk's commit — `generate`, `update`, `later`, Mentor's `arm`… @returns {Promise<object>} an outcome */
    const commit = useCallback(async (agent, action, args = {}) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        const s = ref.current
        try {
            const { rev, ...result } = await api.act(s.sessionId, { agent, action, args, rev: s.agentRev?.[agent] ?? 0 })
            if (Number.isInteger(rev)) dispatch({ type: 'rev', agent, rev })
            return { ok: true, result }
        } catch (err) {
            return _outcome(agent, err, 'That did not go through')
        }
    }, [api, _outcome, ready])

    /**
     * A hand edit of a desk's work (a draft field, Argus's lens, a Prometheus read). `rev`, when given, is the revision
     * the edit was MADE against — a debounced edit sent later must not borrow a newer one, or it would overwrite state
     * the user never saw (phase 8b CR). @returns {Promise<object>} an outcome
     */
    const edit = useCallback(async (agent, change, { rev: madeAt = null } = {}) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        const s = ref.current
        try {
            const rev0 = Number.isInteger(madeAt) ? madeAt : (s.agentRev?.[agent] ?? 0)
            const { rev } = await api.editState(s.sessionId, { agent, edit: change, rev: rev0 })
            if (Number.isInteger(rev)) dispatch({ type: 'rev', agent, rev })
            return { ok: true, result: {}, rev: Number.isInteger(rev) ? rev : null }
        } catch (err) {
            return _outcome(agent, err, 'That change did not go through')
        }
    }, [api, _outcome, ready])

    /**
     * Reopen a saved item at the desk that owns it (a pencil, a card). A desk holding other unsaved work answers
     * `busy` with its agent — the caller asks the user, then repeats with `force`. @returns {Promise<object>} an outcome
     */
    const reopen = useCallback(async (kind, id, { name = null, force = false, reviewMode = false, redraw = false } = {}) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        const s = ref.current
        try {
            return { ok: true, result: await api.edit(s.sessionId, { kind, id, name, force, reviewMode, redraw }) }
        } catch (err) {
            return _outcome(null, err, 'Could not open that')
        }
    }, [api, _outcome, ready])

    /** The mode picker: switch to General or a builder. The floor comes back on the socket. @returns {Promise<object>} an outcome */
    const setMode = useCallback(async (mode) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        try {
            return { ok: true, result: await api.setMode(ref.current.sessionId, mode) }
        } catch (err) {
            return _outcome(null, err, 'Could not switch the mode')
        }
    }, [api, _outcome, ready])

    /** Answer a builder's question card. @returns {Promise<object>} an outcome */
    const answer = useCallback(async (seq, answers, { accounts = [], mainAccountId = null } = {}) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        try {
            return { ok: true, result: await api.answer(ref.current.sessionId, { seq, answers, accounts, mainAccountId }) }
        } catch (err) {
            return _outcome(null, err, 'Those answers did not go through')
        }
    }, [api, _outcome, ready])

    /** "Not now" on a builder's question card: closed unanswered, nothing built, the chat back with Axl. @returns {Promise<object>} an outcome */
    const dismissCard = useCallback(async (seq) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        try {
            return { ok: true, result: await api.dismissCard(ref.current.sessionId, seq) }
        } catch (err) {
            return _outcome(null, err, 'Could not close the questions')
        }
    }, [api, _outcome, ready])

    /** Send a build back to work — the summary's Change, a failed build's Retry, a Recheck. @returns {Promise<object>} an outcome */
    const reworkBuild = useCallback(async (agent, action, text = null) => {
        if (!(await ready())) return { ok: false, reason: 'not_found', message: 'The chat is not open yet', extra: {} }
        try {
            return { ok: true, result: await api.reworkBuild(ref.current.sessionId, { agent, action, text }) }
        } catch (err) {
            return _outcome(agent, err, 'That did not go through')
        }
    }, [api, _outcome, ready])

    return { ...state, send, stop, cancelQueued, choose, startNew, resume, commit, edit, reopen, setMode, answer, dismissCard, reworkBuild }
}
