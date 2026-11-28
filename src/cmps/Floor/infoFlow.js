// INFO AS A DIAGRAM (backend docs/design/one-axl.md §6, step 5, 2026-11-13; Roy: "instead of a lot of words — wherever we
// are, show a schema: hotlist — pick horizon → pick a name → build trade"). Which flow the user is in, its steps, and the
// one they are on — read off what the client already holds (the session's floor, each role's state, its rows, whether the
// Hotlist is open), never guessed. Nothing placeable → null, and Info shows its plain line. Pure.
//
// The doc had the server send `{ flow, step }` with each turn; the client already receives every role's state live, so
// the step is computed here from the same data instead of a second copy and a new payload field.

export const FLOWS = Object.freeze({
    // Talking with Axl, nothing open: one step (Roy, 2026-11-13: "maybe just — ask Axl").
    axl:        { title: 'Talking with Axl',   steps: ['Ask Axl'] },
    hotlist:    { title: 'From the Hotlist',   steps: ['Pick a horizon', 'Pick a name', 'Build the trade', 'Arm it'] },
    trade:      { title: 'Building a trade',   steps: ['Direction', 'Horizon', 'Levels', 'Size', 'Confirm & arm'] },
    portfolio:  { title: 'Building a portfolio', steps: ['Mandate', 'Find names', 'Research', 'Allocate', 'Review'] },
    coverage:   { title: 'Researching a company', steps: ['Name', 'Research', 'Verdict & target'] },
    // Two steps (backend echo-desk.md, 2026-11-19): the event framed and mapped, then the map.
    events:     { title: 'Who an event reaches', steps: ['Mapping the event', 'The map'] },
})

// A LIST's Info (drive:all, 2026-11-17: every list but the Hotlist showed its name over an empty column). Not a flow the
// user is IN, so nothing is lit (`current: -1`) — the steps say what the list holds and how a row gets there and leaves.
// Copy from the app's own vocabulary: entityStatus BUCKET_LABEL, the queue rule (CLAUDE.md), the map's own legend.
export const LIST_FLOWS = Object.freeze({
    positions: { title: 'Positions',       steps: ['A trade or a holding fills', 'Open here, with its P&L', 'Leaves when it closes'] },
    queued:    { title: 'Awaiting orders', steps: ['You confirm a decision', 'Its venue is shut — queued, never fired', 'Sent when the venue opens'] },
    trade:     { title: 'Your trades',     steps: ['Built in the chat', 'Watching — the monitor reads it', 'Ready — the order is placed', 'In position', 'Closed'] },
    portfolio: { title: 'Your portfolios', steps: ['Built in the chat', 'Waiting — not activated yet', 'Activated — its holdings are watched', 'Holdings enter and close'] },
    calendar:  { title: 'Calendar',        steps: ['Each day: earnings, Fed, IPOs', 'Open a day for its names', 'A ticker opens its chart'] },
    forecasts: { title: 'Forecast view',   steps: ["What's on the table: the network's note and flags", 'Colour: the lean, Near or Far — W / L a call', 'Open an industry for what drives it and its companies', 'Open a company for its story'] },
    // The situation network (situation-network.md; allow-listed users only, 2026-11-23).
    situation: { title: 'Situation network', steps: ['The current state, dated', 'Questions about what is next, with probabilities', 'Links spread each change', 'Industries scored over every path', 'Graded forward'] },
})

/** The trader's build record: what is SETTLED on the name being built (the server's ledger, mentorBuild.util). */
function settledOf(mentor) {
    const build = mentor?.draft?.build
    const name = (build?.names ?? []).find(n => n.asset === build?.active) ?? null
    return name?.settled ?? {}
}

/** Where a trade build stands: the first step not yet settled. */
function tradeStep(mentor) {
    const s = settledOf(mentor)
    if (!s.direction) return 0
    if (!s.horizon) return 1
    if (!s.entries) return 2
    if (!s.size) return 3
    return 4
}

/**
 * @param {{ floor?: string|null, agentState?: object, rows?: object[], hotlistOpen?: boolean }} p
 * @returns {{ key: string, title: string, steps: string[], current: number } | null}
 */
export function infoFlow({ floor = null, agentState = {}, rows = [], hotlistOpen = false, list = null } = {}) {
    const st = agentState ?? {}
    const mentorAt = st.mentor?.draft?.asset ? st.mentor : null
    const at = (key, current) => ({ key, ...FLOWS[key], current: Math.max(0, Math.min(current, FLOWS[key].steps.length - 1)) })

    // INFO DESCRIBES WHAT IS ON SCREEN (Roy, 2026-11-13). An open LIST covers the chat, so Info belongs to the list
    // ("if the user opens one of the lists it covers the chat box — so Info now belongs to the list"): the Hotlist is
    // its own flow from its first step, whatever the chat behind it is building; a list whose Info is not written yet
    // shows its name — never the chat's diagram. The chat's flow comes back when the list closes.
    if (hotlistOpen || list?.key === 'hotlist') return at('hotlist', 0)
    if (list?.label) {
        const f = LIST_FLOWS[list.key]
        return { key: `list:${list.key}`, title: f?.title ?? list.label, steps: f?.steps ?? [], current: -1 }
    }
    if (floor === 'mentor') return at('trade', mentorAt ? tradeStep(mentorAt) : 0)
    if (floor === 'portfolio') {
        const p = st.portfolio ?? {}
        if (p.reviewMode) return at('portfolio', 4)
        if (p.pendingPlan) return at('portfolio', 3)
        if (p.mandate) return at('portfolio', 1)
        return at('portfolio', 0)
    }
    if (floor === 'analyst') {
        const a = st.analyst ?? {}
        return at('coverage', a.standing ? 2 : a.active_symbol ? 1 : 0)
    }
    if (floor === 'echo') {
        const last = (rows ?? []).filter(r => r?.agent === 'echo').at(-1)
        return at('events', last?.role === 'assistant' ? 1 : 0)
    }
    // An old floor on Proteus (no desk since 2026-11-21) is Axl's — the backend gives that session's next turn to him.
    if (!floor || floor === 'axl' || floor === 'proteus') return at('axl', 0)
    return null
}
