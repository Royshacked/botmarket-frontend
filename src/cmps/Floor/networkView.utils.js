// THE FORECAST VIEW ON THE NEW NETWORK (backend services/network/view.js — docs/design/network-ui.md, Roy 2026-12-13).
// Pure helpers: the map's near / far toggle, a tile's numbers and letter, the lists' diagonal, the charts' points, the entity
// page's lines.

import { pct } from './forecastView.utils.js'
import { dayText, VERDICT_LABEL } from './houseTrade.utils.js'

/**
 * NEAR / FAR (Roy, 2026-12-13): each entity's story starts at its first effect; near (swing) is what acts in its first six
 * months, far (long term) what acts after. The map reads one of them.
 */
export const WINDOWS = Object.freeze([{ key: 'near', label: 'Near term (swing)' }, { key: 'far', label: 'Long term' }])
export const DEFAULT_WINDOW = 'near'

/** A window's span in words: "Dec 2026 – Jun 2027", or null (not clear). Pure. */
export function spanText(w) {
    return w?.from ? `${dayText(w.from)} – ${dayText(w.to)}` : null
}

/** An entity's weekly path (`[{ week, near, far }]`) → the two charts' points, `{ near: [{ on, p_win, p_lose }], far }`. Pure. */
export function chartPath(path) {
    const of = (w) => (path ?? []).filter(x => x[w]).map(x => ({ on: x.week, p_win: x[w].p_win, p_lose: x[w].p_lose }))
    return { near: of('near'), far: of('far') }
}

/** The house's trades split by term (the backend's `term`): swing, ending within the near window; long term after it. Pure. */
export function byTerm(rows) {
    return { swing: (rows ?? []).filter(r => r.term === 'swing'), long_term: (rows ?? []).filter(r => r.term !== 'swing') }
}

/** A tile's reading in the map's window → the shape heatClass / callBadge read (`heat`, `call: 'win' | 'lose'`). Pure. */
export function tileOf(h) {
    if (!h) return null
    return { heat: h.heat, p_win: h.p_win, p_lose: h.p_lose, call: h.call?.side === 'up' ? 'win' : h.call?.side === 'down' ? 'lose' : null, size: h.call?.size ?? null,
        big: Boolean(h.big) }
}

/** A size counts on a tile when its chance is this or more (the backend's BIG_AT, services/sizes.js). */
export const SIZE_AT = 0.35

/**
 * HOW BIG THE MOVE (Roy, 2026-12-15: "put arrows above the odds on entity card that describe how big is the move"): one
 * arrow per size — small, medium, large — whose chance is SIZE_AT or more, each way, from the backend's ladder. A large
 * rise likely: ▲▲▲. `{ up, down }` counts, or null with no ladder. Pure.
 */
export function sizeArrows(h) {
    const l = h?.ladder
    if (!l) return null
    const n = (xs) => (xs ?? []).filter(x => Number.isFinite(x) && x >= SIZE_AT).length
    return { up: n(l.up), down: n(l.down) }
}

/**
 * A tile's or a reading's line, with its call. With the backend's LADDER (sizes.js, §9b — Roy, 2026-12-15: "55 percent up a
 * little or 55 percent blow upwards?"): every size, in percent of its own move where it has one ("55% up (50% by 10%+, 44%
 * by 20%+) · 35% down (…)"); without it, "win 62% · lose 20%". Pure.
 */
export function readingText(h) {
    if (!h || (h.p_win == null && h.p_lose == null)) return 'no reading'
    const call = h.call ? ` — called ${h.call.side} ${h.call.size}` : ''
    return h.ladder?.line ? `${h.ladder.line}${call}` : `win ${pct(h.p_win)} · lose ${pct(h.p_lose)}${call}`
}

/** The map's rows grouped by sector, each group's tiles hottest first; the sector itself first in its group. Pure. */
export function networkBySector(v) {
    const sectors = new Map((v?.sectors ?? []).map(s => [s.code, { ...s, tiles: [] }]))
    for (const i of v?.industries ?? []) {
        const g = sectors.get(i.sector) ?? sectors.set(i.sector ?? '—', { code: i.sector ?? '—', name: i.sector ?? 'Other', tiles: [] }).get(i.sector ?? '—')
        g.tiles.push(i)
    }
    const heat = (r) => r.heat?.heat ?? -2
    return [...sectors.values()].sort((a, b) => String(a.name).localeCompare(String(b.name))).map(g => ({ ...g, tiles: [...g.tiles].sort((x, y) => heat(y) - heat(x)) }))
}

/** The one list's horizon (network-ui.md 6): the diagonal fills with colour by the horizon's length — a share of two years. */
export function diagonalStyle(fill) {
    const f = Math.max(0, Math.min(1, Number(fill) || 0))
    return { '--fv-diag': `${Math.round(f * 100)}%` }
}

/** "1.7 months" / "1.0 year" for a row's horizon. Pure. */
export function horizonText(months) {
    if (months == null) return '—'
    return months >= 12 ? `${(months / 12).toFixed(1)} years` : `${months} months`
}

/** What a question's date means (network-ui.md 11): set (a known day) or assessed (the analyst's estimate). Pure. */
export function datedText(q) {
    if (!q?.date) return 'no date'
    return q.dated === 'set' ? dayText(q.date) : `about ${dayText(q.date)}`
}

/** A question's answers in one line: "Yes 70% (up small) · No 30%". Pure. */
export function answersText(q) {
    return (q?.answers ?? []).map(a => `${a.label} ${a.p == null ? '—' : pct(a.p)}${a.moves && a.moves !== 'none' ? ` (${a.moves} ${a.size})` : ''}`).join(' · ')
}

/**
 * WHAT TO DO NOW on a list row's horizon (Roy, 2026-12-14, SPCX: the row said BUY, its page "wait…" — "in the rows it's a
 * wait or hold, not buy"): the backend's `now` (house/now.js — the trade's verdict and the setup's way in, the rule the page
 * says too). Buy / Sell only when the way in is open today; Wait otherwise; In when the house's plan filled. A row without
 * `now` (an older backend) says its verdict as before. Pure.
 */
export function nowLabel(h) {
    const a = h?.now?.act
    if (!a) return VERDICT_LABEL[h?.verdict] ?? h?.verdict ?? ''
    return { buy: 'Buy now', sell: 'Sell now', wait: 'Wait', in: 'In', hold: 'Hold' }[a] ?? a
}
/** The row label's colour: a wait or hold is the hold colour; buy / sell / in their verdict's. Pure. */
export const nowClass = (h) => ({ wait: 'hold', hold: 'hold' }[h?.now?.act] ?? h?.verdict)
/** A wait's reason, on hover: which way and from when. Pure. */
export function nowTitle(h) {
    const n = h?.now
    if (n?.act !== 'wait') return undefined
    const side = h.verdict === 'sell' ? 'sell' : 'buy'
    if (n.for === 'price') return n.price != null ? `We would ${side} at about $${n.price} — not yet` : `We would ${side} — the entry is not open yet`
    if (n.for === 'day' || n.for === 'horizon') return n.until ? `We would ${side} from ${dayText(n.until)}` : `We would ${side} later`
    return `We would ${side} — no good entry yet`
}

/** A setup plan's odds (network-ui.md 12, shown as usual): "win 60% · lose 40%" (the target first / the stop first). Pure. */
export function planOddsText(o) {
    if (!o || (o.win == null && o.lose == null)) return null
    return `win ${pct(o.win)} · lose ${pct(o.lose)}${o.fill != null ? ` · fills ${pct(o.fill)}` : ''}`
}
