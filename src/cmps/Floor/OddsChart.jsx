import { useState } from 'react'
import PropTypes from 'prop-types'
import { layoutOdds, nearestDay, valuesOn, dayLabel, pctText, SERIES } from './oddsChart.utils.js'

// THE ODDS DAY BY DAY (Roy, 2026-12-08) — the company page's chart under its story: the odds to beat (win) or trail (lose)
// the S&P 500, near term and long term, a point a day the network read it. Hover a day for its numbers.

const SIZE = { width: 640, height: 220, pad: { l: 38, r: 128, t: 12, b: 26 } }

export function OddsChart({ path }) {
    const [hover, setHover] = useState(null)
    const L = layoutOdds(path, SIZE)
    if (!L) return <p className="fm-note">No odds on record yet.</p>
    const { width, height, pad } = SIZE
    const onMove = (e) => {
        const box = e.currentTarget.getBoundingClientRect()
        const x = ((e.clientX - box.left) / box.width) * width
        setHover(nearestDay(L.days, x, L.x))
    }
    const vals = hover ? valuesOn(L.lines, hover) : []
    const last = L.days.at(-1)
    const summary = valuesOn(L.lines, last).map(v => `${v.label} ${pctText(v.p)}`).join(', ')
    return (
        <div className="fv-odds">
            <ul className="fv-odds__legend" aria-hidden="true">
                {SERIES.filter(s => L.lines.some(l => l.key === s.key)).map(s => (
                    <li key={s.key}><svg width="22" height="8"><line x1="1" y1="4" x2="21" y2="4" className={`fv-odds__line fv-odds__line--${s.cls}`} strokeDasharray={s.dash ? '5 4' : undefined} /></svg>{s.label}</li>
                ))}
            </ul>
            <div className="fv-odds__plot">
                <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`The odds day by day, ${dayLabel(L.days[0])} to ${dayLabel(last)}. On ${dayLabel(last)}: ${summary}.`}
                    onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
                    {L.yTicks.map(t => (
                        <g key={t.p}>
                            <line x1={pad.l} x2={width - pad.r} y1={t.y} y2={t.y} className="fv-odds__grid" />
                            <text x={pad.l - 6} y={t.y + 4} textAnchor="end" className="fv-odds__tick">{pctText(t.p)}</text>
                        </g>
                    ))}
                    {L.xTicks.map(t => <text key={t.on} x={t.x} y={height - 6} textAnchor="middle" className="fv-odds__tick">{t.text}</text>)}
                    {hover && <line x1={L.x(hover)} x2={L.x(hover)} y1={pad.t} y2={height - pad.b} className="fv-odds__cross" />}
                    {L.lines.map(l => (
                        <g key={l.key}>
                            {l.points.length > 1 && <polyline points={l.points.map(p => `${p.x},${p.y}`).join(' ')} fill="none" className={`fv-odds__line fv-odds__line--${l.cls}`} strokeDasharray={l.dash ? '5 4' : undefined} />}
                            {l.points.map(p => <circle key={p.on} cx={p.x} cy={p.y} r={hover === p.on || l.points.length === 1 ? 4 : 2.5} className={`fv-odds__dot fv-odds__dot--${l.cls}`} />)}
                        </g>
                    ))}
                    {L.ends.map(e => <text key={e.key} x={width - pad.r + 8} y={e.y + 4} className="fv-odds__end">{e.text}</text>)}
                </svg>
                {hover && vals.length > 0 && (
                    <div className="fv-odds__tip" role="status" style={{ left: `${(L.x(hover) / width) * 100}%` }}>
                        <b>{dayLabel(hover)}</b>
                        {vals.map(v => <span key={v.key}>{v.label}: {pctText(v.p)}</span>)}
                    </div>
                )}
            </div>
        </div>
    )
}
OddsChart.propTypes = { path: PropTypes.shape({ near: PropTypes.array, far: PropTypes.array }) }
