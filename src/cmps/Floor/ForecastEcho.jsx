import { Fragment, useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { STATUS, FLAG, TYPE_WORDS, isFlag, words, pct, tone, evidenceWords, recordLine, echoLine, echoHandoff, yardLine } from './echo.utils.js'
import { CoverageRating } from './CoverageDetail.jsx'

// EVENT DRIVEN — Echo in the Forecast view (moved from the Hotlist, Roy 2026-11-29; backend docs/design/echo-pipeline.md).
// Every event — the house's and the user's own — mapped through the supply chain, every link SCORED on the simulator's six
// factors (high at 8 of 12), checked at the 5th session (the flags), watched, and graded against same-sector stand-ins.
// The events newest first, one opened at a time, its links ranked below it (flags first, then score). A linked name opens
// its COMPANY page in the Forecast view (`onCompany`; Roy: the Hotlist's row page is gone); a flagged name goes to the
// trader (`onBuild`), an event to the event analyst (`onAsk`). UNPROVEN until the validation has its events: it says so.

/** The links shown before "All". */
export const LINKS_SHOWN = 12

function EventDetail({ id, coverageOf, onCompany, onAsk = null, onBuild = null }) {
    const [state, setState] = useState({ status: 'loading' })
    const [all, setAll] = useState(false)
    useEffect(() => {
        let alive = true
        forecastService.getEchoEvent(id)
            .then(ev => { if (alive) setState({ status: 'ok', ev }) })
            .catch(() => { if (alive) setState({ status: 'error' }) })
        return () => { alive = false }
    }, [id])
    if (state.status === 'loading') return <p className="fv-dim" role="status">Loading the event…</p>
    if (state.status === 'error') return <p className="fv-warn">The event could not be read.</p>
    const ev = state.ev
    const e = ev.event ?? {}
    // The event's summary rides into the hand-offs: its id and what it was (echoLine reads `whatChanged`, `date`, `origin`).
    const summary = { ...e, id: ev.id ?? id, date: e.date ?? ev.date, origin: e.origin ?? ev.origin, tickers: e.tickers ?? ev.tickers }
    const shown = all ? ev.links : ev.links.slice(0, LINKS_SHOWN)
    return (
        <div className="fv-echo__detail">
            <p className="fv-call"><b>{e.whatChanged}.</b>{e.size ? ` ${e.size}.` : ''}{e.durability?.kind ? <> Durability: <b>{words(e.durability.kind)}</b>{e.durability.why ? ` — ${e.durability.why}` : ''}.</> : null}</p>
            {ev.checked
                ? <p className="fv-dim">{yardLine(ev.checked)}</p>
                : ev.links.length > 0 && <p className="fv-dim">{ev.waiting ?? STATUS[ev.status]?.[1] ?? ''}</p>}
            {ev.error && <p className="fv-warn">Stopped: {ev.error}</p>}
            {!ev.links.length
                ? <p className="fv-dim">{STATUS[ev.status]?.[1] ?? 'No map yet.'}</p>
                : (
                    <div className="fv-table-wrap">
                        <table className="fv-table" aria-label="Who it reaches">
                            <thead>
                                <tr>
                                    <th scope="col">Name</th><th scope="col">Link</th><th scope="col">Direction</th>
                                    <th scope="col" className="fv-num" title="Six factors, 0–2 each; high at 8 of 12">Score</th>
                                    <th scope="col" title="What the SEC filings say: a stated share of revenue, named, or not">Filings</th>
                                    <th scope="col" className="fv-num" title="Its move vs SPY through the 5th session, signed by its direction">Day 5</th>
                                    <th scope="col" title="The day-5 flags: underreacted winner, overreacted loser, fully priced">Flag</th>
                                    <th scope="col" title="The analyst's rating, where he covers the name">Analyst</th>
                                    <th scope="col"><span className="fv-sr">To the trader</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {shown.map((l, i) => {
                                    const cov = l.ticker ? coverageOf(l.ticker) : null
                                    return (
                                        <tr key={`${l.ticker}-${i}`} className={isFlag(l.flag) ? 'fv-table__pick' : undefined} data-symbol={l.ticker}>
                                            <td><button type="button" className="fv-sym" onClick={() => onCompany(l.ticker)} title={`${echoLine(summary, l)} Open ${l.ticker}.`}>{l.ticker}</button></td>
                                            <td title={l.why}>{words(l.relation)} <span className="fv-dim">L{l.layer}</span></td>
                                            <td>{l.direction}</td>
                                            <td className={`fv-num${l.high ? ' fv-up' : ''}`}>{l.total ?? '—'}{l.high ? ' ★' : ''}</td>
                                            <td className="fv-echo__evidence" title={l.filings?.excerpt ?? undefined}>{evidenceWords(l.filings)}</td>
                                            <td className={`fv-num ${tone(l.check?.signedMove)}`}>{pct(l.check?.signedMove)}</td>
                                            <td title={l.flagWhy ?? undefined}>{l.flag ? <span className={isFlag(l.flag) ? 'fv-up' : 'fv-dim'}>{FLAG[l.flag]?.[0] ?? words(l.flag)}</span> : <span className="fv-dim">—</span>}</td>
                                            <td>{cov ? <CoverageRating coverage={cov} /> : <span className="fv-dim">—</span>}</td>
                                            <td>
                                                {/* To the trader: the FLAGGED names only — the leads the doc's rules have levels for (CR 2026-11-19). */}
                                                {onBuild && isFlag(l.flag) && (
                                                    <button type="button" className="cal-link" onClick={() => onBuild(echoHandoff(summary, l))}
                                                        title="The trader builds his regular setup, with Echo's facts and the simulator rules' levels as considerations">Build</button>
                                                )}
                                            </td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            {ev.links.length > LINKS_SHOWN && (
                <button type="button" className="toggle-chip" aria-pressed={all} onClick={() => setAll(a => !a)}>
                    {all ? `Top ${LINKS_SHOWN}` : `All ${ev.links.length} links`}
                </button>
            )}
            {ev.triggers?.length > 0 && <p className="fv-dim">Wave watch: {ev.triggers.slice(-3).map(t => t.what).join(' · ')}</p>}
            <p className="fv-dim">{[ev.map ? `Mapped by ${ev.map.model}` : null, ev.scored ? `scored ${String(ev.scored.scoredAt).slice(0, 10)}` : null,
                ev.mine ? (ev.kind === 'house' ? 'yours — Echo took it as a house event' : 'your event') : `the house's (${words(e.source) || 'intake'})`].filter(Boolean).join(' · ')}</p>
            {onAsk && <button type="button" className="toggle-chip" onClick={() => onAsk(summary)}>Ask about this event</button>}
        </div>
    )
}
EventDetail.propTypes = { id: PropTypes.string.isRequired, coverageOf: PropTypes.func.isRequired, onCompany: PropTypes.func.isRequired, onAsk: PropTypes.func, onBuild: PropTypes.func }

/** The Event driven tab: the label, the validation record so far, the events newest first — one opened at a time. */
export function ForecastEcho({ coverage = [], onCompany, onAsk = null, onBuild = null }) {
    const [data, setData] = useState({ status: 'loading' })
    const [open, setOpen] = useState(null)
    const [tick, setTick] = useState(0)
    useEffect(() => {
        let alive = true
        forecastService.getEcho()
            .then(d => { if (alive) setData({ status: 'ok', ...d }) })
            .catch(() => { if (alive) setData({ status: 'error' }) })
        return () => { alive = false }
    }, [tick])
    const bySymbol = new Map((coverage ?? []).map(c => [String(c?.symbol ?? '').toUpperCase(), c]))
    const coverageOf = (s) => bySymbol.get(String(s).toUpperCase()) ?? null

    return (
        <section className="fv-view fv-echo" aria-label="Event driven">
            <p className="fv-echo__label"><strong>Unproven.</strong> Events traced through the supply chain: every company they reach,
                scored on six factors (high at 8 of 12), checked at the 5th session for the ones the market has not caught up with.
                Graded against same-sector stand-ins — until that has its events, these are leads, not picks.</p>
            {data.status === 'loading' && <p className="fm-note" role="status">Loading…</p>}
            {data.status === 'error' && <p className="fm-note">Couldn’t load the events. <button type="button" className="cal-link" onClick={() => setTick(n => n + 1)}>Try again</button></p>}
            {data.status === 'ok' && <>
                <p className="fv-dim">{recordLine(data.report)}</p>
                {!data.events.length
                    ? <p className="fm-note">No events yet.</p>
                    : (
                        <div className="fv-table-wrap">
                            <table className="fv-table" aria-label="Events">
                                <thead>
                                    <tr>
                                        <th scope="col">Date</th><th scope="col">Event</th><th scope="col">Kind</th><th scope="col">Where</th>
                                        <th scope="col" title="The top-scored names">Top</th>
                                        <th scope="col" title="Flagged at the day-5 check">Flags</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.events.map(e => {
                                        const [word, why] = STATUS[e.status] ?? [e.status, '']
                                        const isOpen = open === e.id
                                        const toggle = () => setOpen(isOpen ? null : e.id)
                                        const who = e.tickers?.join(' / ') || e.origin || e.id
                                        return (
                                            <Fragment key={e.id}>
                                                <tr className="fv-table__row" onClick={toggle}>
                                                    <td>
                                                        <button type="button" className="fv-toggle" aria-expanded={isOpen} aria-label={`${who} event of ${e.date}`}
                                                            onClick={(ev) => { ev.stopPropagation(); toggle() }}>{isOpen ? '▾' : '›'}</button>
                                                        {' '}{e.date}
                                                    </td>
                                                    <td title={e.whatChanged}>{who} <span className="fv-dim">{e.effect === 'up' ? '▲' : e.effect === 'down' ? '▼' : '◆'}</span>{e.mine ? <span className="fv-dim"> · yours</span> : null}</td>
                                                    <td>{TYPE_WORDS[e.type] ?? words(e.type)}</td>
                                                    <td title={e.expiredBecause ?? why}>{word}</td>
                                                    <td>{e.top?.length ? e.top.map(t => `${t.ticker} ${t.total}`).join(' · ') : <span className="fv-dim">—</span>}</td>
                                                    <td>{e.flagged?.length ? <span className="fv-up">{e.flagged.map(f => f.ticker).join(' · ')}</span> : <span className="fv-dim">—</span>}</td>
                                                </tr>
                                                {isOpen && (
                                                    <tr className="fv-echo__open">
                                                        <td colSpan={6}><EventDetail id={e.id} coverageOf={coverageOf} onCompany={onCompany} onAsk={onAsk} onBuild={onBuild} /></td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
            </>}
        </section>
    )
}
ForecastEcho.propTypes = { coverage: PropTypes.array, onCompany: PropTypes.func.isRequired, onAsk: PropTypes.func, onBuild: PropTypes.func }
