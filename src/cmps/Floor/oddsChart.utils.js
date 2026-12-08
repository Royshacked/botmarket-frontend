// THE ODDS DAY BY DAY — the company page's chart (Roy, 2026-12-08: "odds on the y axis, days on the x axis"): the backend's
// companyStory `odds_path` { near: [{ on, p_win, p_lose }], far } laid out for an SVG. Near term and long term each a hue;
// win a solid line, lose a dashed one. Pure.

export const SERIES = Object.freeze([
    { key: 'near_win', window: 'near', side: 'p_win', label: 'Near term · win', cls: 'near', dash: false },
    { key: 'near_lose', window: 'near', side: 'p_lose', label: 'Near term · lose', cls: 'near', dash: true },
    { key: 'far_win', window: 'far', side: 'p_win', label: 'Long term · win', cls: 'far', dash: false },
    { key: 'far_lose', window: 'far', side: 'p_lose', label: 'Long term · lose', cls: 'far', dash: true },
])

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const t = (on) => Date.parse(`${on}T00:00:00Z`)
/** "2026-12-07" → "Dec 7". */
export const dayLabel = (on) => { const d = new Date(t(on)); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` }
export const pctText = (p) => (Number.isFinite(p) ? `${Math.round(p * 100)}%` : '—')

/** Every day on the chart, oldest first. */
export function chartDays(path) {
    return [...new Set([...(path?.near ?? []), ...(path?.far ?? [])].map(p => p.on))].sort()
}

/**
 * The chart laid out in a `width` × `height` box with `pad` { l, r, t, b } → `{ days, x(on), y(p), lines: [{ ...series,
 * points: [{ on, p, x, y }] }], yTicks: [{ p, y }], xTicks: [{ on, x, text }], ends: [{ key, text, y }] }`; null with no
 * point. One day alone sits in the middle.
 */
export function layoutOdds(path, { width, height, pad }) {
    const days = chartDays(path)
    if (!days.length) return null
    const [lo, hi] = [t(days[0]), t(days.at(-1))]
    const W = width - pad.l - pad.r, H = height - pad.t - pad.b
    const x = (on) => (hi === lo ? pad.l + W / 2 : pad.l + ((t(on) - lo) / (hi - lo)) * W)
    const y = (p) => pad.t + (1 - p) * H
    const lines = SERIES.map(s => ({ ...s, points: (path?.[s.window] ?? []).filter(p => Number.isFinite(p[s.side])).map(p => ({ on: p.on, p: p[s.side], x: x(p.on), y: y(p[s.side]) })) }))
        .filter(l => l.points.length)
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map(p => ({ p, y: y(p) }))
    // At most five day labels, evenly picked, the last always shown.
    const span = Math.round((hi - lo) / DAY)
    const every = Math.max(1, Math.ceil(days.length / 5))
    const xTicks = (span === 0 ? days : days.filter((d, i) => (days.length - 1 - i) % every === 0)).map(on => ({ on, x: x(on), text: dayLabel(on) }))
    return { days, x, y, lines, yTicks, xTicks, ends: endLabels(lines, { top: pad.t, bottom: pad.t + H }) }
}

/** Each line's last value labelled at its end, pushed apart so no two overlap (`gap` px), kept inside top..bottom. */
export function endLabels(lines, { top, bottom, gap = 13 }) {
    const out = lines.map(l => { const e = l.points.at(-1); return { key: l.key, cls: l.cls, text: `${l.label.replace(' · ', ' ')} ${pctText(e.p)}`, y: e.y } })
        .sort((a, b) => a.y - b.y)
    for (let i = 1; i < out.length; i++) if (out[i].y - out[i - 1].y < gap) out[i].y = out[i - 1].y + gap
    const over = out.length ? out.at(-1).y - bottom : 0
    if (over > 0) for (const o of out) o.y -= over
    for (let i = 0; i < out.length; i++) if (out[i].y < top) out[i].y = top + i * gap
    return out
}

/** The day nearest an x position → its `on`. */
export function nearestDay(days, x, xOf) {
    let best = null, d = Infinity
    for (const on of days) { const dd = Math.abs(xOf(on) - x); if (dd < d) { d = dd; best = on } }
    return best
}

/** Each series' value on a day → [{ key, label, cls, dash, p }] (the ones with a read that day). */
export function valuesOn(lines, on) {
    return lines.map(l => ({ key: l.key, label: l.label, cls: l.cls, dash: l.dash, p: l.points.find(p => p.on === on)?.p })).filter(v => Number.isFinite(v.p))
}
