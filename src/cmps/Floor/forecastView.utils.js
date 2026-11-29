// THE FORECAST VIEW's arithmetic and words (docs/design/forecast-view.md §2; backend services/situation/forecast.js).
// Pure — ForecastViewPanel renders what these say.

import { heatLevel } from './forecastMap.utils.js'

/** The two windows the network scores: near (0–6 months, the swing window) first. */
export const WINDOWS = Object.freeze([
    { key: 'near', label: 'Near', long: '0–6 months' },
    { key: 'far', label: 'Far', long: '6–24 months' },
])

/** "68%" / "—". */
export function pct(p) {
    return typeof p === 'number' && Number.isFinite(p) ? `${Math.round(p * 100)}%` : '—'
}

/**
 * A tile's colour class from its window's heat (win − lose over the open questions, −1…1): `up-1…4`, `down-1…4`,
 * `flat`, or `none` without a score. Pure.
 */
export function heatClass(w) {
    const lvl = heatLevel(w?.heat, 1)
    return lvl == null ? 'none' : lvl > 0 ? `up-${lvl}` : lvl < 0 ? `down-${-lvl}` : 'flat'
}

/** The call's letter on a tile: W (to win), L (to lose), or null. Pure. */
export function callBadge(w) {
    return w?.call === 'win' ? 'W' : w?.call === 'lose' ? 'L' : null
}

/**
 * A row's network odds (Roy, 2026-11-29: "show the odds … and upside to analyst target") → `{ text, title, cls }` or null:
 * "win 72%" / "lose 64%" when called, else "win 30% · lose 20%"; the title says whose odds (the company's own, its industry's,
 * a theme's) and the window. Pure.
 */
export function oddsText(f) {
    if (!f || (f.p_win == null && f.p_lose == null)) return null
    const text = f.call === 'win' ? `win ${pct(f.p_win)}` : f.call === 'lose' ? `lose ${pct(f.p_lose)}` : `win ${pct(f.p_win)} · lose ${pct(f.p_lose)}`
    const whose = f.on === 'company' ? 'on the company itself' : `on its ${f.on}${f.name ? `, ${f.name}` : ''}`
    const when = f.window === 'far' ? '6–24 months' : 'the next 6 months'
    return { text, cls: `fv-odds fv-odds--${f.call ?? 'none'}`,
        title: `The house's forecast ${whose}, ${when}: the chance the events ahead make it beat (win) or trail (lose) the S&P 500${f.call ? ' — a call (60% or more)' : ''}. A forecast in test.` }
}

/** A window in words: "called to win, 68%" / "called to lose, 82%" / "no call — win 40%, lose 30%". Pure. */
export function callText(w) {
    if (!w) return 'not scored'
    if (w.call === 'win') return `called to win, ${pct(w.p_win)}`
    if (w.call === 'lose') return `called to lose, ${pct(w.p_lose)}`
    return `no call — win ${pct(w.p_win)}, lose ${pct(w.p_lose)}`
}

/**
 * The industries by sector for the map → `[{ code, name, tiles }]`, sectors by their GICS code, tiles hottest first on
 * the window. `sectors` maps a sector code to its name. Pure.
 */
export function bySector(industries = [], sectors = {}, win = 'near') {
    const groups = new Map()
    for (const i of industries) {
        const k = i.sector ?? '—'
        if (!groups.has(k)) groups.set(k, [])
        groups.get(k).push(i)
    }
    const heat = (i) => i[win]?.heat ?? -2
    return [...groups.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)))
        .map(([code, tiles]) => ({ code, name: sectors[code] ?? code, tiles: [...tiles].sort((x, y) => heat(y) - heat(x)) }))
}

/** A market target's line: "pushed up 20% · down 60%". Pure. */
export function marketText(m, win = 'near') {
    const w = m?.[win]
    return w ? `pushed up ${pct(w.up)} · down ${pct(w.down)}` : 'not scored'
}

/** A flag's kind in words. */
export const FLAG_WORDS = Object.freeze({ move: 'Moving', jump: 'Odds jumped', woken: 'Early warning', heat: 'Heating up', below: 'From the companies' })

/** "If …" options of a question on the table: "Hikes 40% · Holds 60%". Pure. */
export function optionsText(q) {
    return (q?.options ?? []).map(o => `${o.label} ${pct(o.p)}`).join(' · ')
}

/** A branch behind a call: "Fed hikes? → Hikes (helps)". Pure. */
export function pathText(p) {
    return `${p.question} → ${p.label} (${p.helps ? 'helps' : 'hurts'})`
}

/** The view a card's focus asks for: a company by ticker, an industry by its code — or null. Pure. */
export function focusView(focus) {
    const sym = String(focus?.symbol ?? '').toUpperCase().trim()
    if (sym) return { level: 'company', symbol: sym }
    const code = String(focus?.code ?? '').trim()
    return code ? { level: 'industry', code } : null
}

// A company's size in the list — the map's own formatter (one, shared).
export { capText } from './forecastMap.utils.js'

/** One window of a company's lead call in words: "called to win, 72% — on its industry Oil & Gas…" / "no call". */
export function leadText(lead, odds = null) {
    // No call (under 60%): the odds all the same, and whose they are (Roy, 2026-11-29).
    if (!lead) return odds && (odds.p_win != null || odds.p_lose != null)
        ? `no call — win ${pct(odds.p_win)} · lose ${pct(odds.p_lose)}, ${odds.on === 'company' ? 'on the company itself' : `on its ${odds.on} ${odds.name ?? ''}`.trim()}`
        : 'no call'
    const on = lead.on === 'company' ? 'on the company itself' : `on its ${lead.on} ${lead.name}`
    return `called to ${lead.call}, ${pct(lead.p)} — ${on}`
}
