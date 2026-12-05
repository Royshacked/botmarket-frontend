// The Forecasts heat map's arithmetic (Roy, 2026-10-14). Pure — the Forecast view (forecastView.utils) reads its heat level here.
//
// A tile's COLOUR is how far the sub-industry has moved against the market over the chosen window; Pythia's verdict
// is a badge ON the colour, never the colour itself — the verdicts are not a scale (swing and long term are different
// books, not more and less bullish), so painting them on one gradient would say something Pythia never said.

import { verdictKey, isLongTermYes } from '../Radar/assessmentWords.js'

/** The windows a reader can colour by. `scale` is the move that reads as full colour in that window. */
export const WINDOWS = [
    { key: 'rel_1m',     label: '1m',  long: '1-month',  scale: 0.10 },
    { key: 'rel_3m',     label: '3m',  long: '3-month',  scale: 0.20 },
    { key: 'excess_12m', label: '12m', long: '12-month', scale: 0.40 },
    { key: 'excess_24m', label: '24m', long: '24-month', scale: 0.80 },
]
/** 3 months is the default (Roy, 2026-10-14): the window closest to a swing's horizon. */
export const DEFAULT_WINDOW = 'rel_3m'
export const windowOf = (key) => WINDOWS.find(w => w.key === key) ?? WINDOWS[1]

/** The verdict filters; `all` shows every tile at full strength. No case has no chip — it is what the rest is. */
export const FILTERS = [
    { key: 'all',       label: 'All' },
    { key: 'swing',     label: 'For swing' },
    { key: 'long_term', label: 'For long term' },
    { key: 'watch',     label: 'Watch' },
    { key: 'avoid',     label: 'Avoid' },
]
const BADGE = { swing: 'S', long_term: 'L', watch: 'W', avoid: 'A' }

/** A tile's NEAR-TERM verdict in today's word, or null when Pythia has not assessed it. */
export const tileVerdict = (tile) => (tile?.assessment?.verdict ? verdictKey(tile.assessment.verdict) : null)

/**
 * Pythia's LONG-TERM call on the tile (backend docs/design/pythia-two-verdicts.md, 2026-10-31): its own answer beside the
 * near term — an industry can be a swing AND long term. A tile from before the split whose verdict was long term reads
 * as a yes.
 */
export const isLongTerm = (tile) => isLongTermYes(tile?.assessment) || tileVerdict(tile) === 'long_term'

/** The corner badge letter of the NEAR term — none for no case or an unassessed tile. */
export const badgeOf = (tile) => (tileVerdict(tile) === 'long_term' ? null : BADGE[tileVerdict(tile)] ?? null)

/** The long-term badge — "L" beside the near-term letter — or null. */
export const longTermBadge = (tile) => (isLongTerm(tile) ? BADGE.long_term : null)

/** The tile's move in the window, or null. */
export const moveOf = (tile, windowKey) => {
    const v = tile?.moves?.[windowKey]
    return typeof v === 'number' && Number.isFinite(v) ? v : null
}

/**
 * How strongly to colour a move: -4..4 (sign = direction), 0 for a move too small to tint, null with no number. A
 * quarter of the window's scale per step, capped at full colour.
 */
export function heatLevel(v, scale) {
    if (typeof v !== 'number' || !Number.isFinite(v) || !(scale > 0)) return null
    const frac = Math.abs(v) / scale
    if (frac < 0.125) return 0
    return Math.sign(v) * Math.min(4, Math.ceil(frac * 4))
}

/** "+12%" / "−4%" / "—". */
export function pctText(v) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '—'
    const r = Math.round(v * 100)
    return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}%`
}

/** An assessment past its reassessment date is shown faded — due, not current. */
export function isStale(tile, now = Date.now()) {
    const e = tile?.assessment?.expires_at
    return Boolean(e) && Date.parse(e) <= now
}

export const matchesFilter = (tile, filter) => !filter || filter === 'all' || (filter === 'long_term' ? isLongTerm(tile) : tileVerdict(tile) === filter)

/**
 * Tiles by GICS sector, then — inside a sector — siblings of one GICS industry side by side, then by name. Each
 * sector carries its verdict counts and its covered-name count. Sectors alphabetical; a tile with no sector last.
 */
export function groupBySector(tiles) {
    const by = new Map()
    for (const t of tiles ?? []) {
        const s = t?.sector ?? 'Unclassified'
        if (!by.has(s)) by.set(s, [])
        by.get(s).push(t)
    }
    const str = (v) => String(v ?? '')
    return [...by.entries()]
        .sort(([a], [b]) => (a === 'Unclassified') - (b === 'Unclassified') || a.localeCompare(b))
        .map(([sector, list]) => {
            const counts = { swing: 0, long_term: 0, watch: 0, avoid: 0 }
            let covered = 0
            for (const t of list) {
                const v = tileVerdict(t)
                if (v in counts && v !== 'long_term') counts[v]++
                if (isLongTerm(t)) counts.long_term++
                covered += t.covered ?? 0
            }
            const sorted = [...list].sort((a, b) => str(a.industry).localeCompare(str(b.industry)) || str(a.name).localeCompare(str(b.name)))
            return { sector, tiles: sorted, counts, covered }
        })
}

const COUNT_WORD = { swing: 'swing', long_term: 'long term', watch: 'watch', avoid: 'avoid' }
/** "2 swing · 1 avoid · 3 covered" — only what is there. */
export function sectorLine({ counts, covered }) {
    const parts = Object.entries(counts).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${COUNT_WORD[k]}`)
    if (covered > 0) parts.push(`${covered} covered`)
    return parts.join(' · ')
}

// ── Themes on the map (Roy, 2026-10-23: "I want to see it in Forecast") ──
// A theme is a value chain of sub-industries (Pythia's Themes), shown as a row of tiles above the sectors. Its colour
// is the same arithmetic as an industry's, over the industries it is made of: the mean move of its DIRECT links in the
// window — what the theme's own hype flag reads — or of all its links when no direct one is on the map.

/** The approved themes, in name order — a proposal or a retired theme is the admin's, on the board. Pure. */
export function mapThemes(themes) {
    return (themes ?? []).filter(t => t?.status === 'approved').sort((a, b) => String(a.name ?? '').localeCompare(String(b.name ?? '')))
}

/** A theme's move in the window from its links' tiles, or null when none of them is on the map. Pure. */
export function themeMove(theme, tilesByCode, windowKey) {
    const moves = (order) => (theme?.links ?? [])
        .filter(l => order == null || l.order === order)
        .map(l => moveOf(tilesByCode.get(l.code), windowKey))
        .filter(v => v != null)
    const xs = moves(1).length ? moves(1) : moves(null)
    return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null
}

/** "$412B" / "$3.1B" / "$640M" / "" */
export function capText(v) {
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return ''
    if (v >= 1e11) return `$${Math.round(v / 1e9)}B`
    if (v >= 1e9) return `$${(v / 1e9).toFixed(1)}B`
    return `$${Math.round(v / 1e6)}M`
}
