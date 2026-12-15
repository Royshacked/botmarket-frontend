import { useState } from 'react'
import PropTypes from 'prop-types'
import { BuildTrade } from './BuildTrade.jsx'

// THE HOUSE'S TRADE on a company (backend services/prometheus/view.tradeView — prometheus-company-layer.md §9.6): with
// PROMETHEUS_LAYER on, the company page shows it in the analyst's coverage's place. Written for users who are new to
// markets (Roy, 2026-12-04: "most users bad with numbers"): what we would do, until when, the price we see, the few ways
// it could go — each a short picture with its chance — and what would prove it wrong. No question ids, no machinery.

import { VERDICT_LABEL, dayText, horizonLine, headVerdict, scenarioLine, planLine, planName, whenText, relationText, setupFor, bottomLine, tradeOptions } from './houseTrade.utils.js'

/**
 * THE TOP OF A COMPANY PAGE (Roy, 2026-12-14): the head, then what to do — big and bright, every way to trade it when there
 * are several, each with its own Build trade (the form opens under it). The story follows; the page ends there.
 */
export function BottomLine({ trade, setups = null, symbol = null }) {
    const [open, setOpen] = useState(null)
    const b = bottomLine(trade, setups)
    if (!b) return null
    const options = tradeOptions(trade, setups)
    const many = options.length > 1
    return (
        <div className="fv-bottom" role="note" aria-label="The bottom line">
            <p className="fv-bottom__head">{b.head}</p>
            {many && <p className="fv-bottom__lead">{options.length} ways to trade it:</p>}
            {options.map(o => (
                <div key={o.key} className="fv-bottom__option">
                    {many && o.label && <p className="fv-bottom__label">{o.label}</p>}
                    <p className="fv-bottom__do">{o.text}</p>
                    {symbol && o.build && (open === o.key
                        ? <BuildTrade symbol={symbol} plan={o.build} label={o.label ?? b.head} onDone={() => setOpen(null)} />
                        : <div className="fv-actions"><button type="button" className="floor-queued__btn" onClick={() => setOpen(o.key)}>Build trade</button></div>)}
                </div>
            ))}
        </div>
    )
}
BottomLine.propTypes = { trade: PropTypes.object, setups: PropTypes.object, symbol: PropTypes.string }

export function HouseTradeMeta({ trade }) {
    const v = headVerdict(trade)
    if (!v) return null
    // A call that comes only after a hold reads WAIT first (Roy, 2026-12-08, QUBT).
    return (
        <>
            {v.later
                ? <><span className="floor-row__rating floor-row__rating--hold">wait</span><span className="fv-dim">then {VERDICT_LABEL[v.verdict] ?? v.verdict} until {dayText(v.ends_on)}</span></>
                : <><span className={`floor-row__rating floor-row__rating--${v.verdict}`}>{VERDICT_LABEL[v.verdict] ?? v.verdict}</span><span className="fv-dim">until {dayText(v.ends_on)}</span></>}
            {trade.illiquid && <span className="floor-row__status" title="A small or thinly traded company: harder to buy and sell">thinly traded</span>}
        </>
    )
}
HouseTradeMeta.propTypes = { trade: PropTypes.object.isRequired }

// HOW WE WOULD TRADE IT (proteus-setup-layer.md §6 6): the house's setup for one horizon — its plans, each a sentence a
// newcomer can act on, when it starts and how long it stands. No odds (Roy, 2026-12-06: "remove the chance").
export function HouseSetup({ setup }) {
    if (!setup) return null
    if (!setup.setup) return <p className="fv-dim">How we would trade it: no plan for now — {setup.why}</p>
    const side = setup.side
    return (
        <div className="fv-setup">
            <p className="fv-call"><b>{setup.carried ? 'How we are trading it.' : 'How we would trade it.'}</b> {setup.why}</p>
            <ul className="fv-list">
                {setup.scenarios.map((s, i) => (
                    <li key={s.id}>
                        <b>{planName(i)}</b> — {s.label.replace(/[.!]+$/, '')}. {planLine(s, side)}
                        {whenText(s.when, s.entry) ? ` ${whenText(s.when, s.entry)}` : ''}
                        {' '}<span className="fv-dim">{s.filled
                            ? `We are in: ${side === 'short' ? 'sold short' : 'bought'} ${dayText(s.filled.date)} at $${s.filled.price}; it runs to its stop, its target or the horizon's end.`
                            : `Stands until ${dayText(s.valid_until)}.`}</span>
                    </li>
                ))}
            </ul>
            {relationText(setup) && <p className="fv-dim">{relationText(setup)}</p>}
        </div>
    )
}
HouseSetup.propTypes = { setup: PropTypes.object }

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
            <p className="fv-dim">From the house’s analyst, {dayText(String(trade.modeled_at ?? trade.made_at).slice(0, 10))}{trade.by !== 'repriced' && trade.by !== 'rerated' ? '' : trade.by === 'rerated' || trade.trigger === 'rule_changed'
                ? `; re-rated ${dayText(String(trade.made_at).slice(0, 10))}: we buy only when a rise is likelier than a fall (and sell only on the reverse)`
                : `; prices updated ${dayText(String(trade.made_at).slice(0, 10))} as the odds moved`}. Not advice.</p>
        </>
    )
}
HouseTrade.propTypes = { trade: PropTypes.object, unread: PropTypes.bool }

/**
 * THE SETUP, its own section under the trade (Roy, 2026-12-08: "then the trade, then the setup"): for each BUY / SELL
 * horizon of the trade, how we would trade it. → null when the trade has no BUY / SELL horizon.
 */
export function HouseSetups({ trade, setups = null }) {
    const hs = (trade?.horizons ?? []).filter(h => h.verdict !== 'hold')
    if (!hs.length) return null
    return (
        <>
            {hs.map(h => (
                <div key={h.ends_on} className="fv-sec">
                    {hs.length > 1 && <p className="fv-call"><b>{VERDICT_LABEL[h.verdict] ?? h.verdict} until {dayText(h.ends_on)}</b></p>}
                    {setupFor(setups, h.ends_on)
                        ? <HouseSetup setup={setupFor(setups, h.ends_on)} />
                        : <p className="fv-dim">No setup on it yet.</p>}
                </div>
            ))}
        </>
    )
}
HouseSetups.propTypes = { trade: PropTypes.object, setups: PropTypes.object }
