import { buttonsInPane } from '../SidePane/buildStatus.js'

// The build's summary, the pure half (BuildSummary.jsx; modes-and-builders.md step 6).

export const STALE_MIN = 30
export const CONFIRM = { mentor: 'generateArmed', portfolio: 'generate', analyst: 'generate', forecast: 'generate' }

/** The desk action Confirm presses: a trade is saved and armed; a book's REVIEW is accepted; a revised thesis updated; a new book or coverage saved. */
export function confirmAction(agent, state) {
    if (agent === 'portfolio' && state?.reviewMode) return 'accept'
    // A thesis being REVISED (a reopened coverage, run as a build — Roy 2026-11-21) is saved over itself, not initiated.
    if (agent === 'analyst' && state?.editing?.kind === 'coverage') return 'update'
    return CONFIRM[agent] ?? 'generate'
}
export const ROLE = { mentor: 'trader', portfolio: 'portfolio manager', analyst: 'analyst', forecast: 'forecast' }

/** The Confirm button's words: a trade is saved and armed; a book's review accepted; a question goes into the forecast. Pure. */
export function confirmLabel(agent, state) {
    if (agent === 'mentor') return 'Confirm — save and arm'
    if (agent === 'portfolio' && state?.reviewMode) return 'Accept the review'
    if (agent === 'forecast') return 'Confirm — into the forecast'
    return 'Confirm'
}

/** Can the build be sent back with the user's words (Change), or rechecked when stale? The Forecast mode's build is code
 * over the user's own question — it has no words to take and no prices to go stale (forecast-questions.md). Pure. */
export const canChange = (agent) => agent !== 'forecast'

/** A Forecast build that ended as an ANSWER (the house tracks it already): nothing to confirm — Done only. Pure. */
export const isAnswer = (agent, state) => agent === 'forecast' && state?.draft?.kind === 'answer'

/**
 * The build the bar is about: a ready one first, then a declined one (no trade), then a failed one. The three builders'
 * builds only while the user is on THAT builder's floor (M20, 2026-12-02): anywhere else their buttons are in the
 * builder's pane (buildStatus.buttonsInPane) — never twice in one view. The Forecast's, wherever the user is. Pure.
 */
export function barBuild(agentState, floor = null) {
    for (const status of ['ready', 'declined', 'failed']) {
        for (const agent of ['mentor', 'portfolio', 'analyst', 'forecast']) {
            const b = agentState?.[agent]?.build
            if (b?.status === status && !buttonsInPane(agent, b, floor)) return { agent, build: b }
        }
    }
    return null
}

/** Minutes since the build was ready (null when unknown). Pure but for the clock. */
export function ageMinutes(build, now = Date.now()) {
    const at = build?.readyAt ?? null
    return Number.isFinite(at) ? Math.max(0, Math.round((now - at) / 60_000)) : null
}

