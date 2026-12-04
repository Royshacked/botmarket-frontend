import PropTypes from 'prop-types'

// THE HOUSE'S TRADE on a company (backend services/prometheus/view.tradeView — prometheus-company-layer.md §9.6): with
// PROMETHEUS_LAYER on, the company page shows it in the analyst's coverage's place. Written for users who are new to
// markets (Roy, 2026-12-04: "most users bad with numbers"): what we would do, until when, the price we see, the few ways
// it could go — each a short picture with its chance — and what would prove it wrong. No question ids, no machinery.

import { VERDICT_LABEL, dayText, horizonLine, headVerdict, scenarioLine } from './houseTrade.utils.js'

export function HouseTradeMeta({ trade }) {
    const v = headVerdict(trade)
    if (!v) return null
    return (
        <>
            <span className={`floor-row__rating floor-row__rating--${v.verdict}`}>{VERDICT_LABEL[v.verdict] ?? v.verdict}</span>
            <span className="fv-dim">until {dayText(v.ends_on)}</span>
            {trade.illiquid && <span className="floor-row__status" title="A small or thinly traded company: harder to buy and sell">thinly traded</span>}
        </>
    )
}
HouseTradeMeta.propTypes = { trade: PropTypes.object.isRequired }

export function HouseTrade({ trade, unread = false }) {
    // A read that failed is said as one — never as "has not looked" (CR 2026-12-04).
    if (!trade && unread) return <p className="fm-note">The house’s trade could not be read just now — try again in a moment.</p>
    if (!trade) return <p className="fm-note">No trade on it yet — the house’s analyst has not looked at this company.</p>
    return (
        <>
            <p className="fv-call"><b>{trade.has_trade ? 'A trade.' : 'No trade for now.'}</b> {trade.why}</p>
            {trade.horizons.map(h => (
                <div key={h.ends_on} className="fv-sec">
                    <p className="fv-call">{horizonLine(h)}{h.conviction ? <span className="fv-dim"> Confidence: {h.conviction}.</span> : null}</p>
                    {h.scenarios?.length > 0 && (
                        <ul className="fv-list">
                            {h.scenarios.map(s => (
                                <li key={s.key}>{scenarioLine(s)}</li>
                            ))}
                        </ul>
                    )}
                    {h.decided_by && <p className="fv-dim">What decides it: {h.decided_by}</p>}
                    {h.breaks && <p className="fv-dim">What would prove it wrong: {h.breaks}</p>}
                </div>
            ))}
            <p className="fv-dim">From the house’s analyst, {dayText(String(trade.modeled_at ?? trade.made_at).slice(0, 10))}{trade.by === 'repriced' ? `; prices updated ${dayText(String(trade.made_at).slice(0, 10))} as the odds moved` : ''}. Not advice.</p>
        </>
    )
}
HouseTrade.propTypes = { trade: PropTypes.object, unread: PropTypes.bool }
