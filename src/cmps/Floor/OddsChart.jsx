import { useId, useState } from 'react'
import PropTypes from 'prop-types'
import { layoutNet, nearestPoint, dayLabel, pctText, netText } from './oddsChart.utils.js'
import { chartPath, spanText } from './networkView.utils.js'

// THE ODDS WEEK BY WEEK (Roy, 2026-12-08; back on the new network 2026-12-13) — two small charts, near term (swing) left,
// long term right: one line each, the odds to win minus the odds to lose, green above zero (leaning to win) and red below
// (leaning to lose), a point a network week. Hover a week for its odds.

// Drawn at about the size it shows at on a desktop panel, so the axis text stays small.
const SIZE = { width: 440, height: 190, pad: { l: 44, r: 12, t: 10, b: 24 } }

function NetChart({ title, points, span = null, empty = 'No odds on record yet.' }) {
    const id = useId().replace(/:/g, '')
    const [hover, setHover] = useState(null)
    const L = layoutNet(points, SIZE)
    const caption = <figcaption className="fv-odds__title">{title}{span && <span className="fv-dim"> · {span}</span>}</figcaption>
    if (!L) return <figure className="fv-odds__chart">{caption}<p className="fm-note">{empty}</p></figure>
    const { width, height, pad } = SIZE
    const last = L.points.at(-1)
    const onMove = (e) => {
        const box = e.currentTarget.getBoundingClientRect()
        setHover(nearestPoint(L.points, ((e.clientX - box.left) / box.width) * width))
    }
    const line = L.points.map(p => `${p.x},${p.y}`).join(' ')
    const dots = (cls) => L.points.map(p => <circle key={p.on} cx={p.x} cy={p.y} r={hover?.on === p.on || L.points.length === 1 ? 4 : 2.5} className={`fv-odds__dot fv-odds__dot--${cls}`} />)
    return (
        <figure className="fv-odds__chart">
            {caption}
            <div className="fv-odds__plot">
                <svg viewBox={`0 0 ${width} ${height}`} role="img"
                    aria-label={`${title}: the odds to win minus the odds to lose, ${dayLabel(L.points[0].on)} to ${dayLabel(last.on)}. On ${dayLabel(last.on)}: win ${pctText(last.p_win)}, lose ${pctText(last.p_lose)}.`}
                    onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                    <defs>
                        <clipPath id={`${id}-up`}><rect x={0} y={0} width={width} height={L.zeroY} /></clipPath>
                        <clipPath id={`${id}-down`}><rect x={0} y={L.zeroY} width={width} height={height - L.zeroY} /></clipPath>
                    </defs>
                    {L.yTicks.map(tk => (
                        <g key={tk.v}>
                            <line x1={pad.l} x2={width - pad.r} y1={tk.y} y2={tk.y} className={tk.v === 0 ? 'fv-odds__zero' : 'fv-odds__grid'} />
                            <text x={pad.l - 6} y={tk.y + 4} textAnchor="end" className="fv-odds__tick">{tk.text}</text>
                        </g>
                    ))}
                    {L.xTicks.map(tk => <text key={tk.on} x={tk.x} y={height - 6} textAnchor="middle" className="fv-odds__tick">{tk.text}</text>)}
                    {hover && <line x1={hover.x} x2={hover.x} y1={L.top} y2={L.bottom} className="fv-odds__cross" />}
                    {/* The same line twice, each clipped to its side of zero: green above, red below. */}
                    <g clipPath={`url(#${id}-up)`}>
                        {L.points.length > 1 && <polyline points={line} fill="none" className="fv-odds__line fv-odds__line--win" />}
                        {dots('win')}
                    </g>
                    <g clipPath={`url(#${id}-down)`}>
                        {L.points.length > 1 && <polyline points={line} fill="none" className="fv-odds__line fv-odds__line--lose" />}
                        {dots('lose')}
                    </g>
                </svg>
                {hover && (
                    <div className="fv-odds__tip" role="status" style={{ left: `${(hover.x / width) * 100}%` }}>
                        <b>{dayLabel(hover.on)}</b>
                        <span>Win {pctText(hover.p_win)} · lose {pctText(hover.p_lose)}</span>
                        <span>{netText(hover.net)}</span>
                    </div>
                )}
            </div>
        </figure>
    )
}
NetChart.propTypes = { title: PropTypes.string.isRequired, points: PropTypes.array, span: PropTypes.string, empty: PropTypes.string }

const NOT_CLEAR = 'Not clear — nothing the network waits for acts in it.'

/** The two charts from the network's weekly path (`[{ week, near, far }]`); `near` / `far`: this week's, for the spans. */
export function OddsChart({ path, near = null, far = null }) {
    const pts = chartPath(path)
    return (
        <div className="fv-odds">
            <NetChart title="Near term (swing)" points={pts.near} span={spanText(near)} empty={near ? 'No odds on record yet.' : NOT_CLEAR} />
            <NetChart title="Long term" points={pts.far} span={spanText(far)} empty={far ? 'No odds on record yet.' : NOT_CLEAR} />
        </div>
    )
}
OddsChart.propTypes = { path: PropTypes.array, near: PropTypes.object, far: PropTypes.object }
