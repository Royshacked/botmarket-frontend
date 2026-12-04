// A BUILD IN THE BACKGROUND, as the screen says it (docs/design/modes-and-builders.md step 5b; backend desks/builds.js).
// Pure: the build of a builder, its words, the latest step it took (its last reply — a build's replies are the pane's,
// not the chat's), and which builds just changed (the pane opens; a ready one is announced).

export const BUILDERS = Object.freeze(['mentor', 'portfolio', 'analyst', 'forecast'])

// ── AN OPEN BUILD STAYS OPEN UNTIL THE USER PRESSES ONE OF ITS BUTTONS (Roy, 2026-12-02 — modes-and-builders.md M20) ──
// The twin of the backend's services/desks/openBuild.js. For the three builders a `build` on the state, whatever its
// status, is OPEN: its pane cannot be closed or hidden, no new build of that builder starts over it, New session waits.

/** The builders the rule holds for — the Forecast mode is out of it. */
export const GUARDED = Object.freeze(['mentor', 'portfolio', 'analyst'])
const WHAT = { mentor: 'setup', portfolio: 'portfolio', analyst: 'coverage' }

/** This builder's open build, or null. Pure. */
export function openBuildOf(agentState, agent) {
    return GUARDED.includes(agent) ? (agentState?.[agent]?.build ?? null) : null
}

/** The guarded builders with an open build, in GUARDED order. Pure. */
export function openBuilds(agentState) {
    return GUARDED.filter(a => openBuildOf(agentState, a))
}

/**
 * The trader's unsaved setup built in words (no `build`) on ANOTHER name than `ticker` → its name, else null — M20 holds
 * for it (Roy, 2026-12-04; the backend's openBuild.draftInTheWay). The same name carries on. Pure.
 */
export function draftInTheWay(agentState, agent, ticker) {
    const s = agentState?.[agent]
    if (agent !== 'mentor' || s?.build) return null
    const on = String(s?.draft?.asset ?? '').toUpperCase().trim()
    const t = String(ticker ?? '').toUpperCase().trim()
    return on && t && on !== t ? on : null
}

/** The refusal for a draft in the way — the server's own words. Pure. */
export const draftOpenNotice = (name) => `Finish the open ${name} setup first — Generate or Discard it`

/** The plain one-liner — the server's own words for `build_open`. Pure. */
export function buildOpenNotice(agent) {
    return `Finish the open ${WHAT[agent] ?? 'build'} build first — Generate or Dismiss it`
}

/** The desk action a build's Dismiss presses: a saved item being edited (a revision, a review) is left with Later; new work is discarded. Pure. */
export const dismissAction = (state) => (state?.editing ? 'later' : 'discard')

/**
 * Where a build's buttons show, so they show ONCE (M20): the chat's bar and summary carry a ready / declined / failed build
 * while the user is on ITS builder's floor; everywhere else — and a build still at work (queued, building, awaiting) —
 * its buttons are in its pane. Pure.
 */
export const CHAT_BAR_STATUSES = Object.freeze(['ready', 'declined', 'failed'])
export function buttonsInPane(agent, build, floor) {
    if (!build || !GUARDED.includes(agent)) return false
    return !(floor === agent && CHAT_BAR_STATUSES.includes(build.status))
}

const ROLE = { mentor: 'trader', portfolio: 'portfolio manager', analyst: 'analyst', forecast: 'forecast' }

/** The status in words. */
export function buildWords(agent, build) {
    if (!build) return null
    const who = `The ${ROLE[agent] ?? 'desk'}`
    switch (build.status) {
        case 'queued':   return `${build.title} — queued: it starts when the build ahead of it is done.`
        case 'building': return agent === 'forecast' ? `Checking ${build.title} against the forecast — and building it when the house does not track it. The chat is free meanwhile.` : `${who} is building ${build.title} in the background. The chat is free meanwhile.`
        case 'awaiting': return `${who} has a question on ${build.title} — answer it on the card above the chat.`
        case 'ready':    return agent === 'forecast' ? `${build.title} is ready. Review it — Confirm puts a built question into the forecast.` : `${build.title} is ready. Review it here, then Generate.`
        case 'failed':   return `${build.title} did not finish — Retry or Dismiss it.`
        // The analyst's "nothing to build" is a PASS — no price target it can defend (the TSLA prod build, 2026-11-21: it
        // read "found no trade on coverage").
        case 'declined': return agent === 'analyst'
            ? `${who} passed on ${build.title}: ${build.reason}`
            : agent === 'forecast' ? `${build.title} was not built: ${build.reason}`
            // A book that could not be fitted to its hard limits (Roy 2026-12-03): Change or Dismiss — never a Confirm.
            : agent === 'portfolio' ? `${build.title} needs a change: ${build.reason}`
            : `${who} found no trade on ${build.title.replace(/ trade$/, '')}: ${build.reason}`
        default:         return null
    }
}

/** The builder's latest step: its last reply that belongs to the build (ref.build), or null. */
export function lastStep(rows, agent, build) {
    if (!build) return null
    for (let i = (rows ?? []).length - 1; i >= 0; i--) {
        const r = rows[i]
        if (r.agent === agent && r.role === 'assistant' && (r.ref?.build === build.id || r.ref?.fromBuild === build.id)) return r.content
    }
    return null
}

/** The builds by agent → `${id}|${status}` — what a change is detected on. */
export function buildKeys(agentState) {
    const out = {}
    for (const a of BUILDERS) { const b = agentState?.[a]?.build; if (b) out[a] = `${b.id}|${b.status}` }
    return out
}

/** Which builds started and which became ready between two snapshots (buildKeys). */
export function buildChanges(prev, next, agentState) {
    const started = [], ready = []
    for (const [a, key] of Object.entries(next)) {
        if (prev[a] === key) continue
        const status = agentState?.[a]?.build?.status
        if (status === 'building' || status === 'awaiting') started.push(a)
        if (status === 'ready') ready.push(a)
    }
    return { started, ready }
}
