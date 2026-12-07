// THE CHAT'S MODE (docs/design/modes-and-builders.md M3/M4, backend services/desks/modes.js): General — Axl, who asks the
// specialists — or one of the builders. Derived from the floor, exactly as the server derives it: a builder on the floor
// is its mode, anyone else is General. Pure.

/** The picker's options, in its order. `mode` is what the server takes; `short` is the chip inside the prompt box. */
export const MODE_OPTIONS = Object.freeze([
    { mode: 'general',   label: 'General',           short: 'General',   hint: 'Ask anything — Axl answers' },
    { mode: 'mentor',    label: 'Trader',            short: 'Trader',    hint: 'Build one trade' },
    { mode: 'portfolio', label: 'Portfolio manager', short: 'Portfolio', hint: 'Build or review a portfolio' },
    // The Analyst mode (coverage) left on 2026-12-05 with his desk (prometheus-company-layer.md §11).
    // The Forecast mode (backend docs/design/forecast-questions.md, Roy 2026-11-29): a question to the house's forecast.
    // ADMIN ONLY since 2026-12-07 (axl-analysis-offer.md §2 4): a user asks Axl, who offers our analysis department.
    { mode: 'forecast',  label: 'Forecast',          short: 'Forecast',  hint: "Ask the house's forecast a question — what could happen, or how a company could do", admin: true },
])

/** The modes a user may pick: an admin-only one only for the admin. */
export function modeOptionsFor(isAdmin) {
    return MODE_OPTIONS.filter(o => !o.admin || isAdmin)
}

const BUILDERS = new Set(['mentor', 'portfolio', 'forecast'])

/** The mode a floor means. */
export function modeOf(floor) {
    return BUILDERS.has(floor) ? floor : 'general'
}

/** The option for a mode (General for anything unknown). */
export function modeOption(mode) {
    return MODE_OPTIONS.find(o => o.mode === mode) ?? MODE_OPTIONS[0]
}
