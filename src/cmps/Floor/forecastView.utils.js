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

const SIZE_WORD = Object.freeze({ small: 'a small move', medium: 'a medium move', large: 'a large move' })
const WHEN_WORD = Object.freeze({ near: 'within 6 months', far: '6–24 months out', later: 'later' })

/**
 * A company story's path in one line of facts (backend companyStory.companyPaths; forecast-view.md §2b):
 * "55% · a small move · within 6 months · decided by 2027-03-05". Pure.
 */
export function pathMeta(l) {
    return [`${pct(l?.p)} likely`, SIZE_WORD[l?.size] ?? null, WHEN_WORD[l?.window] ?? null, l?.decided_by ? `decided by ${l.decided_by}` : null]
        .filter(Boolean).join(' · ')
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
        title: `The house's forecast ${whose}, ${when}: the chance the events ahead push it up (win) or down (lose)${f.call ? ' — a call (60% or more, 40 points ahead of the other side)' : ''}. A forecast in test.` }
}

/** A window in words: "called to win, 68%" / "called to lose, 82%" / "no call — win 40%, lose 30%". Pure. */
export function callText(w) {
    if (!w) return 'not scored'
    if (w.call === 'win') return `called to win, ${pct(w.p_win)}`
    if (w.call === 'lose') return `called to lose, ${pct(w.p_lose)}`
    return `no call — win ${pct(w.p_win)}, lose ${pct(w.p_lose)}`
}

/**
 * The industries by sector for the map → `[{ code, name, row, tiles }]`, sectors by their GICS code, tiles hottest first
 * on the window. `sectors` maps a sector code to its name; `sectorRows` are the sectors scored AS A WHOLE (coverage §5,
 * 2026-11-30), each `row` its group's (null when not scored) — a sector with a row and no industry still shows. Pure.
 */
export function bySector(industries = [], sectors = {}, win = 'near', sectorRows = []) {
    const groups = new Map()
    for (const i of industries) {
        const k = i.sector ?? '—'
        if (!groups.has(k)) groups.set(k, [])
        groups.get(k).push(i)
    }
    for (const r of sectorRows) if (r.gics && !groups.has(r.gics)) groups.set(r.gics, [])
    const rowOf = new Map(sectorRows.map(r => [r.gics, r]))
    const heat = (i) => i[win]?.heat ?? -2
    return [...groups.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)))
        .map(([code, tiles]) => ({ code, name: sectors[code] ?? rowOf.get(code)?.name ?? code, row: rowOf.get(code) ?? null, tiles: [...tiles].sort((x, y) => heat(y) - heat(x)) }))
}

/** A market target's line: "pushed up 20% · down 60%". Pure. */
export function marketText(m, win = 'near') {
    const w = m?.[win]
    return w ? `pushed up ${pct(w.up)} · down ${pct(w.down)}` : 'not scored'
}

/**
 * An index's or a sector's window as a line: "up 1% · down 99% · large fall 69%" (the large rise too when it is there).
 * `w`: `{ up, down }` (the market) or a windowView (`p_win`, `p_lose`); `t`: its tail. Pure.
 */
export function indexText(w, t) {
    if (!w) return 'not scored'
    const up = w.up ?? w.p_win, down = w.down ?? w.p_lose
    const big = t ? [t.down > 0 ? `large fall ${pct(t.down)}` : null, t.up > 0 ? `large rise ${pct(t.up)}` : null].filter(Boolean) : []
    return [`up ${pct(up)}`, `down ${pct(down)}`, ...big].join(' · ')
}

/** Sectors as a whole, the ones that say the most first: a crisis / upside flag, then the largest chance of a large move. Pure. */
export function sectorsByNote(rows = []) {
    const big = (r) => Math.max(r.tail?.near?.down ?? 0, r.tail?.near?.up ?? 0, r.tail?.far?.down ?? 0, r.tail?.far?.up ?? 0)
    return [...rows].sort((a, b) => (b.flags?.length ? 1 : 0) - (a.flags?.length ? 1 : 0) || big(b) - big(a))
}

/** A flag's kind in words (an index's badge; a kind "Moving this week" has no group for). */
export const FLAG_WORDS = Object.freeze({ move: 'Moving', jump: 'Odds jumped', woken: 'Early warning', heat: 'Heating up', below: 'From the companies', crisis: 'Crisis possible', upside: 'Upside building', building: 'Building' })

/** The groups of "Moving this week", in order (Roy, 2026-12-08: grouped by kind, nothing dropped). */
export const FLAG_GROUPS = Object.freeze([
    { key: 'crisis', head: 'Crisis possible' }, { key: 'upside', head: 'Upside building' }, { key: 'heat', head: 'Heating up' },
    { key: 'building-up', head: 'Building up' }, { key: 'building-down', head: 'Building down' },
    { key: 'jump', head: 'Odds jumped' }, { key: 'woken', head: 'Early warning' }, { key: 'below', head: 'From the companies' },
    { key: 'move', head: 'Moving' },
])
/** How many of a group show before "show all". */
export const FLAG_GROUP_SHOWN = 5

const REAL_RANK = { real: 0, unclear: 1, noise: 2 }
const groupKey = (f) => (f?.kind === 'building' ? `building-${f.direction === 'down' ? 'down' : 'up'}` : f?.kind)

/**
 * The week's flags grouped by kind → `[{ key, head, flags }]`, in FLAG_GROUPS' order, empty groups left out; a kind the
 * list does not know goes last under its own name. Within Building, real first, "maybe noise" last; otherwise the order
 * they came in. Every flag is kept. Pure.
 */
export function groupFlags(flags = []) {
    const by = new Map()
    for (const f of flags ?? []) { const k = groupKey(f); if (!by.has(k)) by.set(k, []); by.get(k).push(f) }
    const known = FLAG_GROUPS.filter(g => by.has(g.key)).map(g => ({ ...g, flags: by.get(g.key) }))
    const other = [...by.keys()].filter(k => !FLAG_GROUPS.some(g => g.key === k)).map(k => ({ key: String(k), head: FLAG_WORDS[k] ?? String(k), flags: by.get(k) }))
    return [...known, ...other].map(g => (g.key.startsWith('building-')
        ? { ...g, flags: g.flags.map((f, i) => [f, i]).sort(([a, i], [b, j]) => (REAL_RANK[a.real] ?? 1) - (REAL_RANK[b.real] ?? 1) || i - j).map(([f]) => f) }
        : g))
}

/** A flag's tag inside its group (the group says its kind): what it is on, and for what is building how sure. Pure. */
export function flagTag(f) {
    if (f?.kind === 'building') return [f.target, f.real === 'noise' ? 'maybe noise' : f.real === 'unclear' ? 'unclear' : null].filter(Boolean).join(' · ')
    return f?.window === 'far' ? '6–24 months' : f?.window === 'near' ? 'next 6 months' : ''
}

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
    // No call (under 60%, or not 40 points ahead): the odds all the same, and whose they are (Roy, 2026-11-29).
    if (!lead) return odds && (odds.p_win != null || odds.p_lose != null)
        ? `no call — win ${pct(odds.p_win)} · lose ${pct(odds.p_lose)}, ${odds.on === 'company' ? 'on the company itself' : `on its ${odds.on} ${odds.name ?? ''}`.trim()}`
        : 'no call'
    const on = lead.on === 'company' ? 'on the company itself' : `on its ${lead.on} ${lead.name}`
    return `called to ${lead.call}, ${pct(lead.p)} — ${on}`
}

// ─── HEATING UP · COOLING DOWN (backend docs/design/heating-cooling.md §5): a row's base and what moved ───

const DAY_FMT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** "Dec 1" from "2026-12-01". */
export const shortDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d ?? '')) ? DAY_FMT.format(new Date(`${d}T12:00:00Z`)) : '')

/** What moved: "62% → 74% since Dec 1", "now 55%" with nothing to compare, '' with nothing. */
export function moveText(m) {
    if (!m) return ''
    if (m.then != null && m.now != null) return `${pct(m.then)} → ${pct(m.now)}${m.since ? ` since ${shortDay(m.since)}` : ''}`
    return m.now != null ? `now ${pct(m.now)}` : ''
}

export const KIND_WORD = Object.freeze({ industry: 'Industry', theme: 'Theme', sector: 'Sector' })
const HORIZON_WINDOW = Object.freeze({ near: 'next 6 months', far: '6–24 months' })

/**
 * A heat row → `{ base, odds, setup }`: the base (a company's "SELL to Mar 31 · $310 → $345", a group's "To win · next 6
 * months"), the odds that moved (the setup's chance for a setup row) and, on a company whose setup also moved, the
 * setup's. The direction is the CASE's: a SELL heating is the case to sell getting stronger.
 */
export function heatRow(x) {
    if (x.kind === 'company') {
        const money = (v) => (typeof v === 'number' ? `$${v >= 100 ? Math.round(v) : v.toFixed(2)}` : null)
        const to = [money(x.price), money(x.pt)].filter(Boolean).join(' → ')
        const base = [`${String(x.verdict ?? '').toUpperCase()}${x.ends_on ? ` to ${shortDay(x.ends_on)}` : ''}`, to].filter(Boolean).join(' · ')
        const trade = moveText(x.move), setup = moveText(x.move?.setup)
        if (x.what === 'setup') return { base, odds: setup ? `setup ${setup}` : '', setup: null }
        return { base, odds: trade ? `odds ${trade}` : '', setup: x.what === 'both' && setup ? `setup ${setup}` : null }
    }
    const base = `To ${x.side === 'lose' ? 'lose' : 'win'} · ${HORIZON_WINDOW[x.window] ?? ''}`
    const m = moveText(x.move)
    return { base, odds: m ? `odds ${m}` : '', setup: null }
}

// ─── THE OPENING LINES (Roy, 2026-12-08: everywhere a group or a company opens) ───

/** "Near term: win 53%, lose 33%" — a window's odds in one line; "Near term: not scored" without them. Pure. */
export function termLine(label, w) {
    return w && (w.p_win != null || w.p_lose != null) ? `${label}: win ${pct(w.p_win)}, lose ${pct(w.p_lose)}` : `${label}: not scored`
}
/** The two opening lines: near (0–6 months) and long (6–24 months) term. Pure. */
export const termLines = (near, far) => [termLine('Near term', near), termLine('Long term', far)]
