import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { DetailPanel } from '../DetailPanel/DetailPanel.jsx'
import { useDetailPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { CoverageActions } from '../Radar/CoverageActions.jsx'
import { CoverageDetail, CoverageMeta } from './CoverageDetail.jsx'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { bookTiming } from './hotlist.utils.js'
import { WINDOWS, pct, heatClass, callBadge, callText, bySector, marketText, FLAG_WORDS, optionsText, pathText, focusView, capText } from './forecastView.utils.js'
import '../Radar/IndustryView.scss'

// THE FORECAST VIEW (docs/design/forecast-view.md §2; Roy, 2026-11-28) — the situation network's results for EVERY user,
// READ-ONLY. It replaced the Forecasts heat map (Pythia's) under the same menu entry and panel id, so a card that opens a
// company or an industry (`focus`) still lands here. Three levels in one panel, each replacing the last, with a back arrow:
//   the view     what's on the table (the week's note and the network's flags), the market (pushed up / down by its
//                events — never a price forecast), the heat map of industries and themes (Near / Far), the questions that
//                matter most, and the house's Swing / Long term lists with the timing read
//   an industry  its calls, the branches behind them with why, its flags, its companies (the network's own calls first)
//   a company    its story: the network's call on it or its industry, the branches behind, the measured read, its
//                place on the lists, and the analyst's thesis with the coverage actions the old map carried
// It is a forward test, untested — the page says so.

export const FORECAST_PANEL_ID = 'forecasts'
const TOP = { level: 'view' }

export function ForecastViewPanel({ coverage = [], focus = null, onEditCoverage, onRetireCoverage, onDeleteCoverage }) {
    const { isOpen } = useDetailPanel(FORECAST_PANEL_ID)
    const isAdmin = Boolean(useAuth()?.isAdmin)
    const [view, setView] = useState(TOP)
    const [win, setWin] = useState('near')
    const [data, setData] = useState({ status: 'idle', data: null })
    const [detail, setDetail] = useState({ key: null, status: 'idle', data: null })
    const [retry, setRetry] = useState(0)
    const [writing, setWriting] = useState(false)

    // Every open starts on the view — unless a card asked for a company or an industry, which may arrive just before or
    // just after the open (the old map's rule, kept).
    const [wasOpen, setWasOpen] = useState(isOpen)
    const [seenFocus, setSeenFocus] = useState(focus)
    // A focus already there at mount (a card pressed before the Floor mounted the panel) counts as an ask too.
    const [pending, setPending] = useState(() => focusView(focus))
    let pend = pending
    if (focus !== seenFocus) {
        setSeenFocus(focus)
        const target = focusView(focus)
        if (target) {
            if (isOpen && wasOpen) { setView(target); pend = null }
            else pend = target
        }
    }
    if (isOpen !== wasOpen) {
        setWasOpen(isOpen)
        if (isOpen) { setView(pend ?? TOP); pend = null }
    }
    if (pend !== pending) setPending(pend)

    // The view is read on every open — a panel left open across a weekly run should not need a reload.
    useEffect(() => {
        if (!isOpen) return
        let live = true
        setData(d => ({ status: 'loading', data: d.data }))
        forecastService.getForecast().then(
            d => { if (live) setData({ status: 'ok', data: d }) },
            () => { if (live) setData(d => ({ status: 'error', data: d.data })) },
        )
        return () => { live = false }
    }, [isOpen, retry])

    const key = view.level === 'industry' ? `i:${view.code}` : view.level === 'company' ? `c:${view.symbol}` : null
    useEffect(() => {
        if (!isOpen || !key) return
        let live = true
        setDetail({ key, status: 'loading', data: null })
        const read = view.level === 'industry' ? forecastService.getIndustry(view.code) : forecastService.getCompany(view.symbol)
        read.then(
            d => { if (live) setDetail({ key, status: 'ok', data: d }) },
            () => { if (live) setDetail({ key, status: 'error', data: null }) },
        )
        return () => { live = false }
    }, [isOpen, key, retry]) // eslint-disable-line react-hooks/exhaustive-deps

    // Each step starts at its top (the panel body is one scroller across the levels).
    const bodyRef = useRef(null)
    useEffect(() => { bodyRef.current?.closest('.detail-panel__body')?.scrollTo?.(0, 0) }, [key])

    const d = data.data
    const here = detail.key === key ? detail : { key, status: 'loading', data: null }
    const back = (label, to) => <button type="button" className="cal-nav__btn" onClick={() => setView(to)}>‹ {label}</button>
    const windows = (
        <div className="cal-nav" role="group" aria-label="Window">
            {WINDOWS.map(w => (
                <button key={w.key} type="button" className={`cal-nav__btn${win === w.key ? ' cal-nav__btn--on' : ''}`} aria-pressed={win === w.key}
                    onClick={() => setWin(w.key)} title={`The network's ${w.long} window`}>{w.label}</button>
            ))}
        </div>
    )
    const writeNote = async () => {
        setWriting(true)
        try { await forecastService.writeNote(); setRetry(n => n + 1) } catch { /* the note stays as it was */ } finally { setWriting(false) }
    }

    let title, meta = null, actions, body
    if (view.level === 'company') {
        const cov = coverage.find(c => String(c?.symbol ?? '').toUpperCase() === view.symbol) ?? null
        title = view.symbol
        meta = cov ? <CoverageMeta coverage={cov} /> : null
        // Edit opens the analyst IN the chat column — the one this panel covers — so it closes the panel first.
        const edit = onEditCoverage && (c => { closePanel(); onEditCoverage(c) })
        actions = (
            <div className="cal-nav">
                {cov && <CoverageActions coverage={cov} onEdit={edit} onRetire={onRetireCoverage} onDelete={onDeleteCoverage} />}
                {view.from ? back(view.from.name ?? 'Industry', { level: 'industry', code: view.from.code }) : back('Forecast', TOP)}
            </div>
        )
        body = <CompanyStory story={here} coverage={cov} onRetry={() => setRetry(n => n + 1)} />
    } else if (view.level === 'industry') {
        title = here.data?.row?.name ?? 'Industry'
        actions = <div className="cal-nav">{windows}{back('Forecast', TOP)}</div>
        body = <IndustryStory story={here} win={win} onRetry={() => setRetry(n => n + 1)}
            onPick={sym => setView({ level: 'company', symbol: sym, from: { code: view.code, name: here.data?.row?.name ?? null } })} />
    } else {
        title = 'Forecast view'
        meta = d?.run ? <span>the network’s run of {d.run.as_of} · a forward test, untested</span> : null
        actions = (
            <div className="cal-nav">
                {windows}
                {isAdmin && d?.run && (
                    <button type="button" className="cal-nav__btn" onClick={writeNote} disabled={writing} title="Write this run's note now (one paid call)">
                        {writing ? 'Writing…' : 'Write the note'}
                    </button>
                )}
            </div>
        )
        body = <TheView data={data} win={win} onRetry={() => setRetry(n => n + 1)}
            onPickIndustry={code => setView({ level: 'industry', code })} onPickSymbol={sym => setView({ level: 'company', symbol: sym })} />
    }

    return (
        <DetailPanel id={FORECAST_PANEL_ID} kicker="Forecast view" title={title} meta={meta} actions={actions} className="cal-panel fm-panel fv-panel" container bare>
            <div ref={bodyRef}>{body}</div>
        </DetailPanel>
    )
}
ForecastViewPanel.propTypes = {
    coverage:         PropTypes.array,
    // `{ symbol }` or `{ code }` — a fresh object per ask (a card pressed twice is two asks).
    focus:            PropTypes.object,
    onEditCoverage:   PropTypes.func,
    onRetireCoverage: PropTypes.func,
    onDeleteCoverage: PropTypes.func,
}

// ─── the view ───

function TheView({ data, win, onRetry, onPickIndustry, onPickSymbol }) {
    const d = data.data
    if (data.status === 'error' && !d) return <p className="fm-note">Couldn’t load the forecast. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    if (!d) return <p className="fm-note" role="status">Loading the forecast…</p>
    if (!d.run) return <p className="fm-note">The network has no run yet — the forecast appears after its first one.</p>
    const w = WINDOWS.find(x => x.key === win)
    return (
        <div className="fv-view">
            <Section head="What’s on the table" line={`the network’s note of ${d.note?.as_of ?? d.run.as_of}`}>
                {d.note ? (
                    <div className="fv-note">
                        {d.note.market && <p><b>The market.</b> {d.note.market}</p>}
                        {d.note.industries && <p><b>Industries.</b> {d.note.industries}</p>}
                        {d.note.themes && <p><b>Themes.</b> {d.note.themes}</p>}
                        {d.note.can_happen?.length > 0 && (
                            <>
                                <p><b>What can happen.</b></p>
                                <ul className="fv-list">{d.note.can_happen.map((x, i) => <li key={i}>{x}</li>)}</ul>
                            </>
                        )}
                    </div>
                ) : <p className="fm-note">This week’s note is not written yet.</p>}
                {d.flags?.length > 0 && (
                    <ul className="fv-flags" aria-label="The network's flags">
                        {d.flags.map((f, i) => (
                            <li key={i} className={`fv-flag fv-flag--${f.kind}`}>
                                <span className="fv-flag__kind">{FLAG_WORDS[f.kind] ?? f.kind}</span>
                                <span className="fv-flag__line">{f.line ?? f.name}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>

            {d.market?.length > 0 && (
                <Section head="The market" line="the chance the network’s events push each index up or down — not a price forecast; it holds shocks, not the usual drift, so it leans to down">
                    <div className="fm-grid">
                        {d.market.map(m => (
                            <div key={m.code} className={`fm-tile fm-tile--${heatClass(m[win] ? { heat: m[win].up - m[win].down } : null)}`} title={`${m.name}: ${marketText(m, win)}`}>
                                <span className="fm-tile__name">{m.symbol ?? m.code} · {m.name}</span>
                                <span className="fm-tile__foot"><span className="fm-tile__move">{marketText(m, win)}</span></span>
                            </div>
                        ))}
                    </div>
                </Section>
            )}

            <Section head="Industries" line={`${w.long}: colour the lean (win − lose over the open questions); W / L a call (60% or more)`}>
                {d.themes?.length > 0 && (
                    <div className="fm-sector fm-sector--themes" aria-label="Themes">
                        <h3 className="fm-sector__head">Themes<span className="fm-sector__line">groups of companies across industries</span></h3>
                        <div className="fm-grid">{d.themes.map(t => <Tile key={t.code} row={t} win={win} onPick={onPickIndustry} />)}</div>
                    </div>
                )}
                {bySector(d.industries, d.sectors, win).map(s => (
                    <div key={s.code} className="fm-sector" aria-label={s.name}>
                        <h3 className="fm-sector__head">{s.name}</h3>
                        <div className="fm-grid">{s.tiles.map(t => <Tile key={t.code} row={t} win={win} onPick={onPickIndustry} />)}</div>
                    </div>
                ))}
            </Section>

            {d.questions?.length > 0 && (
                <Section head="The questions that matter most" line="open, with the network’s odds; the ones that move the most industries">
                    <ul className="fv-list fv-questions">
                        {d.questions.map(q => (
                            <li key={q.node_id}><span className="fv-q">{q.question}</span>{q.resolve_by && <span className="fv-dim"> · by {q.resolve_by}</span>}<br /><span className="fv-dim">{optionsText(q)}</span></li>
                        ))}
                    </ul>
                </Section>
            )}

            {d.lists && ['swing', 'long_term'].map(b => (
                <Section key={b} head={b === 'swing' ? 'Swing — months' : 'Long term — years'} line="the analyst’s names on the house’s list, with the timing read">
                    {(d.lists[b] ?? []).length ? (
                        <ul className="fm-cos">
                            {d.lists[b].map(r => {
                                const t = bookTiming(r)
                                return (
                                    <li key={r.symbol}>
                                        <button type="button" className="fm-co fm-co--covered fv-row" onClick={() => onPickSymbol(r.symbol)} title={t?.title ?? 'Read its story'}>
                                            <span className="fm-co__sym">{r.symbol}</span>
                                            <span className="fm-co__name">{r.name ?? r.industry ?? ''}</span>
                                            <span className="fm-co__cap">{typeof r.upside_pct === 'number' ? `${r.upside_pct > 0 ? '+' : ''}${r.upside_pct.toFixed(0)}%` : ''}</span>
                                            <span className={t?.cls ?? 'fm-co__none'}>{t?.text ?? 'no read'}</span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>
                    ) : <p className="fm-note">Nothing on this list right now.</p>}
                </Section>
            ))}
        </div>
    )
}
TheView.propTypes = { data: PropTypes.object.isRequired, win: PropTypes.string.isRequired, onRetry: PropTypes.func.isRequired, onPickIndustry: PropTypes.func.isRequired, onPickSymbol: PropTypes.func.isRequired }

function Section({ head, line = null, children }) {
    return (
        <section className="fv-sec">
            <h3 className="fm-sector__head">{head}{line && <span className="fm-sector__line">{line}</span>}</h3>
            {children}
        </section>
    )
}
Section.propTypes = { head: PropTypes.string.isRequired, line: PropTypes.string, children: PropTypes.node }

function Tile({ row, win, onPick }) {
    const w = row[win]
    const badge = callBadge(w)
    return (
        <button type="button" className={`fm-tile fm-tile--${heatClass(w)}`} onClick={() => onPick(row.code)} data-code={row.code}
            title={`${row.name}\n${callText(w)}${w?.settled ? `\n(answered events add ${pct(w.settled)})` : ''}`}>
            <span className="fm-tile__name">{row.name}</span>
            <span className="fm-tile__foot"><span className="fm-tile__move">{w ? `${pct(w.p_win)} / ${pct(w.p_lose)}` : '—'}</span></span>
            {badge && <span className={`fm-tile__badge fm-tile__badge--${badge === 'W' ? 'swing' : 'avoid'} fm-tile__badge--high`} aria-label={badge === 'W' ? 'Called to win' : 'Called to lose'}>{badge}</span>}
        </button>
    )
}
Tile.propTypes = { row: PropTypes.object.isRequired, win: PropTypes.string.isRequired, onPick: PropTypes.func.isRequired }

// ─── an industry ───

function Paths({ paths }) {
    if (!paths?.length) return <p className="fm-note">Nothing open moves it in this window.</p>
    return (
        <ul className="fv-list">
            {paths.map((p, i) => <li key={i}>{pathText(p)}{p.resolve_by && <span className="fv-dim"> · by {p.resolve_by}</span>}{p.why && <><br /><span className="fv-dim">{p.why}</span></>}</li>)}
        </ul>
    )
}
Paths.propTypes = { paths: PropTypes.array }

function IndustryStory({ story, win, onRetry, onPick }) {
    if (story.status === 'error') return <p className="fm-note">Couldn’t load the industry. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    const s = story.data
    if (!s) return <p className="fm-note" role="status">Loading…</p>
    return (
        <div className="fm-industry">
            <Section head="The network’s call" line={`run of ${s.run.as_of}`}>
                <p className="fv-call">Near (0–6 months): {callText(s.row.near)}. Far (6–24 months): {callText(s.row.far)}.</p>
            </Section>
            <Section head="What drives it" line={WINDOWS.find(x => x.key === win).long}><Paths paths={s.paths[win]} /></Section>
            {s.flags?.length > 0 && (
                <Section head="Flags this week">
                    <ul className="fv-list">{s.flags.map((f, i) => <li key={i}>{f.line ?? f.name}</li>)}</ul>
                </Section>
            )}
            <Section head="Companies" line="the network’s own calls first; ◆ the analyst covers it">
                {!s.companies?.length ? <p className="fm-note">No companies on file here.</p> : (
                    <ul className="fm-cos">
                        {s.companies.map(c => (
                            <li key={c.symbol}>
                                <button type="button" className="fm-co fm-co--covered" onClick={() => onPick(c.symbol)} title="Read its story">
                                    <span className="fm-co__sym">{c.symbol}</span><OwnedBadge symbol={c.symbol} />
                                    <span className="fm-co__name">{c.name ?? ''}</span>
                                    <span className="fm-co__cap">{capText(c.market_cap)}</span>
                                    <span className="fm-co__cov">{c.call ? callText(c.call[win]) : ''}{c.covered ? ' ◆' : ''}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
        </div>
    )
}
IndustryStory.propTypes = { story: PropTypes.object.isRequired, win: PropTypes.string.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

// ─── a company ───

function CompanyStory({ story, coverage, onRetry }) {
    const s = story.data
    // The analyst's thesis is the client's (already loaded): it shows at once, whatever the network's read is doing.
    const thesis = <Section head="The analyst">{coverage ? <CoverageDetail coverage={coverage} /> : <p className="fm-note">The analyst has no thesis on it.</p>}</Section>
    if (!s) {
        const said = story.status === 'loading'
            ? <p className="fm-note" role="status">Loading the network’s read…</p>
            : <p className="fm-note">The network has no read on it. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
        return <div className="fm-industry"><Section head="The network">{said}</Section>{thesis}</div>
    }
    const t = s.list ? bookTiming(s.list) : null
    return (
        <div className="fm-industry">
            <Section head="The network"><p className="fv-call">{s.line}</p></Section>
            {s.paths && (
                <Section head={s.paths.on === 'company' ? 'What drives its own call' : `What drives its industry — ${s.paths.name}`}>
                    <Paths paths={s.paths.near?.length ? s.paths.near : s.paths.far} />
                </Section>
            )}
            {s.list && (
                <Section head={s.list.book === 'swing' ? 'On the Swing list' : 'On the Long term list'}>
                    <p className="fv-call">{t ? t.line : 'No timing read yet.'}</p>
                </Section>
            )}
            {s.measured && (s.measured.swing || s.measured.long) && (
                <Section head="How it moves" line="measured from its own candles — a description, not a rule">
                    {s.measured.swing && <p className="fv-call"><b>Swing.</b> {s.measured.swing}</p>}
                    {s.measured.long && <p className="fv-call"><b>Long term.</b> {s.measured.long}</p>}
                </Section>
            )}
            {thesis}
        </div>
    )
}
CompanyStory.propTypes = { story: PropTypes.object.isRequired, coverage: PropTypes.object, onRetry: PropTypes.func.isRequired }
