// THE HOUSE'S BOOK in the Forecast view (since the Hotlist was deleted, 2026-11-29): the Swing and Long term lists and
// the Covered companies — Prometheus's live coverage, split by its target's horizon (backend houseBook.service). The
// words and numbers for a row, the trader's timing read, where a name came from, and the hand-off to Mentor. Pure.

const _sp = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—')

/** The two lists — the house's coverage by its target's horizon (backend houseBook.service BOOKS). */
export const BOOK_ORDER = Object.freeze(['swing', 'long_term'])
export const BOOK_LABEL = Object.freeze({ swing: 'Swing', long_term: 'Long term' })

/** Every live row of the book, both horizons, each tagged with the book it sits in (`book`) — the Covered tab. Pure. */
export function coveredRows(book) {
    return BOOK_ORDER.flatMap(b => (book?.[b] ?? []).map(r => ({ ...r, book: b })))
}

/**
 * The row a company page hands to the trader (2026-12-04: SPCX's page said "BUY until Jun 30, 2027" and Build sent the
 * Swing row's hold). With the house's trade, the row of the horizon the header shows (`head`: headVerdict's
 * {verdict, ends_on}) — by its day; else the first row that is not a hold, else the first. null for none. Pure.
 */
export function pageRow(rows, head = null) {
    const list = rows ?? []
    const day = head?.ends_on ? String(head.ends_on).slice(0, 10) : null
    return (day && list.find(r => String(r.target_date ?? '').slice(0, 10) === day))
        || list.find(r => r.rating && r.rating !== 'hold') || list[0] || null
}

const BUY = new Set(['strong_buy', 'buy'])
/** A long the house would buy (a rating of buy or strong buy). */
export const isBuy = (row) => BUY.has(row?.rating)

/** A rating in words: "strong buy". */
export const ratingText = (row) => (row?.rating ? String(row.rating).replace('_', ' ') : null)

/** The upside to the analyst's target, as a short cell: "+18%", or null. */
export const upsideText = (row) => (Number.isFinite(row?.upside_pct) ? `${row.upside_pct > 0 ? '+' : ''}${row.upside_pct.toFixed(0)}%` : null)

/**
 * A book row's RESULT as a short mark `{ text, title, tone }`. Pure. Settled: ✓ hit, ✗ broken, expired; live: the move
 * since the target was set, its tone by how it stands against SPY over the same days.
 */
export function bookResult(row) {
    if (!row) return null
    const since = _sp(row.since_set_pct), vs = _sp(row.vs_spy)
    const moved = row.since_set_pct != null ? ` — ${since} since the target was set${row.vs_spy != null ? `, ${vs} vs SPY` : ''}` : ''
    switch (row.state) {
    case 'hit':     return { text: '✓ hit', tone: 'good', title: `The target was reached${moved}` }
    case 'broken':  return { text: '✗ broken', tone: 'bad', title: `The analyst marked the thesis broken${moved}` }
    case 'expired': return { text: 'expired', tone: 'bad', title: `The target date passed without a hit${moved}` }
    default:
        if (row.since_set_pct == null) return { text: '—', tone: 'dim', title: 'No price on the day the target was set yet — it is read in the background' }
        // Within a tenth of a point of SPY (a target set today has moved nothing yet) is neither ahead nor behind.
        return { text: `${since}${row.vs_spy != null ? ` (${vs})` : ''}`, tone: row.vs_spy == null || Math.abs(row.vs_spy) < 0.1 ? 'dim' : row.vs_spy > 0 ? 'good' : 'bad',
            title: `Since the target was set (${String(row.set_at).slice(0, 10)}): ${since}${row.vs_spy != null ? `; SPY ${_sp(row.spy_since_pct)} — ${vs} against it` : ''}` }
    }
}

/** The timing verdicts and their words (backend bookTiming ALL_VERDICTS; forecast-view.md §6 2). */
const TIMING_WORDS = Object.freeze({
    now: { text: 'Now', cls: 'now', said: 'a buy now' },
    wait: { text: 'Wait', cls: 'wait', said: 'wait for a lower price' },
    wait_odds: { text: 'Wait', cls: 'wait', said: 'wait for the network to call it' },
    against: { text: 'Against', cls: 'wait', said: 'the network calls it to lose' },
})

/**
 * THE TRADER'S TIMING READ on a book row (backend bookTiming.service): the network's odds on the company and its industry
 * decide whether it may be a buy (`wait_odds`, `against` — by code), then the trader reads the chart for now or a price
 * (`now`, `wait`). → `{ text, cls, title, line, week }` or null without one. Pure.
 */
export function bookTiming(row) {
    const t = row?.timing
    const words = TIMING_WORDS[t?.verdict]
    if (!words) return null
    const waits = t.verdict === 'wait' || t.verdict === 'wait_odds'
    const week = t.week ? `week of ${t.week}` : null
    const said = [waits && t.wait_for ? `Wait for ${t.wait_for}.` : null, t.why, t.wrong_if ? `Wrong if: ${t.wrong_if}` : null].filter(Boolean)
    const head = waits ? `Wait — for ${t.wait_for ?? 'the network to call it'}.` : t.verdict === 'against' ? 'Against.' : 'Now.'
    return {
        text: words.text, cls: `fv-timing fv-timing--${words.cls}`,
        title: [`The trader's timing read${week ? ` (${week})` : ''}: ${words.said}`, ...said].join(' — '),
        line: [head, t.why, t.wrong_if ? `Wrong if: ${t.wrong_if}` : null].filter(Boolean).join(' '),
        week,
    }
}

/** The weekly chain's sources: Pythia's (asleep since 2026-11-28) and the situation network's (backend houseBook CHAIN_SOURCES). */
export const isChain = (origin) => origin?.source === 'pythia' || origin?.source === 'network'

/** The window words a network call speaks for. */
const NETWORK_WINDOW = Object.freeze({ swing: 'near term (0–6 months)', long_term: 'long term (6–24 months)' })

/** Where a name came from, in a few words: the network's call on its company, industry or theme, or the desk. Pure. */
export function bookOrigin(row) {
    const o = row?.origin
    // The house's analyst's trade (backend houseBook with PROMETHEUS_LAYER): the forecast named it, he made the call.
    if (o?.source === 'prometheus') return { text: 'Analysis', title: `Our analysis department${o.why ? `: ${o.why}` : ''}` }
    if (!isChain(o)) return { text: 'desk', title: 'Researched at the desk (not sent by the forecast)' }
    if (o.source === 'network') {
        const on = o.kind === 'company' ? `${row.symbol} itself` : `the ${o.kind ?? 'industry'} ${o.subject ?? ''}`
        const p = typeof o.p === 'number' ? ` (${Math.round(o.p * 100)}%)` : ''
        if (o.still === false) {
            return { text: `${o.subject ?? 'Network call'} · no longer called`,
                title: `Sent by the situation network's call on ${on} to win${p}, ${NETWORK_WINDOW[o.verdict] ?? ''}; it no longer makes that call — off the ${o.verdict === 'long_term' ? 'Long term' : 'Swing'} list, the coverage still live` }
        }
        return { text: o.subject ?? 'Network call', title: `The situation network calls ${on} to win${p}, ${NETWORK_WINDOW[o.verdict] ?? ''}${o.as_of ? ` (run of ${o.as_of})` : ''} → the analyst` }
    }
    // An older name, sent by the industry strategist before she slept.
    return { text: o.subject ?? 'Industry call', title: `Sent by the industry strategist's call on the ${o.kind ?? 'industry'} ${o.subject ?? ''} → the analyst` }
}

/**
 * "Build a setup" on a book row → the hand-off candidate (`handoffTurn`'s input), or null when it names nothing. The row
 * rides as which list; the server reads the name's coverage back for Mentor (bookSeed). It opens RISK-BASED (the thesis
 * lens): a hand-off carries no setup of the user's (backend docs/design/mentor-modes.md, 2026-11-01).
 */
export function bookHandoff(row, column) {
    if (!row?.symbol || !BOOK_ORDER.includes(column)) return null
    // A SELL of the house's analyst is a short (his verdicts: BUY · HOLD · SELL, a SELL is a short).
    const short = row?.origin?.source === 'prometheus' && /sell/.test(row?.rating ?? '')
    return { ticker: row.symbol, direction: short ? 'short' : 'long', thesis: handoffRead(row, column), book: { column } }
}

/**
 * The read Mentor's opening sentence carries for a book row: the house's thesis in numbers — the rating, the valuation and
 * its date — and the reason it came. "valued at", not "target": this sentence is sent as the USER's, and a "target" in
 * their mouth was built as their take-profit (NXST, 2026-10-31).
 */
export function handoffRead(row, column) {
    const head = [row?.rating ? `rated ${row.rating.replace('_', ' ')} by the analyst` : null,
        Number.isFinite(row?.target) ? `valued at ${row.target.toFixed(2)}${row.target_date ? ` by ${row.target_date}` : ''}` : null].filter(Boolean).join(', ')
    const why = row?.origin?.why ?? null
    return [head ? `${head} (a ${BOOK_LABEL[column]?.toLowerCase() ?? 'book'} name)` : null, why].filter(Boolean).join(' — ') || null
}
