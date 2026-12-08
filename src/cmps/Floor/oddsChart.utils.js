// THE ODDS DAY BY DAY — the company page's charts (Roy, 2026-12-08): near term on the left, long term on the right, each
// ONE line — the odds to win minus the odds to lose (the S&P 500 the yardstick) — green above zero, red below. The
// backend's companyStory `odds_path` { near: [{ on, p_win, p_lose }], far } laid out for an SVG. Pure.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const t = (on) => Date.parse(`${on}T00:00:00Z`)
/** "2026-12-07" → "Dec 7". */
export const dayLabel = (on) => { const d = new Date(t(on)); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` }
export const pctText = (p) => (Number.isFinite(p) ? `${Math.round(p * 100)}%` : '—')
/** A net as a signed whole percent: "+40%", "−12%", "0%". */
export const netText = (n) => { const v = Math.round(n * 100); return v > 0 ? `+${v}%` : v < 0 ? `−${-v}%` : '0%' }

/** A window's points → [{ on, net, p_win, p_lose }], oldest first (a point without both odds is left out). */
export function netPoints(points) {
    return (points ?? []).filter(p => Number.isFinite(p.p_win) && Number.isFinite(p.p_lose))
        .map(p => ({ on: p.on, p_win: p.p_win, p_lose: p.p_lose, net: p.p_win - p.p_lose }))
        .sort((a, b) => a.on.localeCompare(b.on))
}

/**
 * One window laid out in `width` × `height` with `pad` { l, r, t, b } → `{ points: [{ ...p, x, y }], zeroY, top, bottom,
 * yTicks: [{ v, y, text }], xTicks: [{ on, x, text }], x(on), y(net) }`, or null with no point. The scale is symmetric
 * around zero, to the next 25% over the largest swing (at least ±50%). One day alone sits in the middle.
 */
export function layoutNet(points, { width, height, pad }) {
    const ps = netPoints(points)
    if (!ps.length) return null
    const [lo, hi] = [t(ps[0].on), t(ps.at(-1).on)]
    const W = width - pad.l - pad.r, H = height - pad.t - pad.b
    const m = Math.min(1, Math.max(0.5, Math.ceil(Math.max(...ps.map(p => Math.abs(p.net))) / 0.25 - 1e-9) * 0.25))
    const x = (on) => (hi === lo ? pad.l + W / 2 : pad.l + ((t(on) - lo) / (hi - lo)) * W)
    const y = (n) => pad.t + ((m - n) / (2 * m)) * H
    const xs = ps.length <= 3 ? ps : [ps[0], ps[Math.floor((ps.length - 1) / 2)], ps.at(-1)]
    return {
        points: ps.map(p => ({ ...p, x: x(p.on), y: y(p.net) })), x, y, zeroY: y(0), top: pad.t, bottom: pad.t + H,
        yTicks: [m, 0, -m].map(v => ({ v, y: y(v), text: netText(v) })),
        xTicks: [...new Map(xs.map(p => [p.on, { on: p.on, x: x(p.on), text: dayLabel(p.on) }])).values()],
    }
}

/** The point nearest an x position → it, or null. */
export function nearestPoint(points, x) {
    let best = null, d = Infinity
    for (const p of points ?? []) { const dd = Math.abs(p.x - x); if (dd < d) { d = dd; best = p } }
    return best
}
