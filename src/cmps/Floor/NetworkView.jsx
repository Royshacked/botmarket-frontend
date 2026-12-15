import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { heatClass, callBadge, pct } from './forecastView.utils.js'
import { heatmapPhoto } from './heatmapPhotos.js'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { VERDICT_LABEL, dayText, planLine, planName, whenText, relationText } from './houseTrade.utils.js'
import { WINDOWS, tileOf, readingText, sizeArrows, networkBySector, diagonalStyle, horizonText, datedText, answersText, planOddsText, nowLabel, nowClass, nowTitle } from './networkView.utils.js'
import { OddsChart } from './OddsChart.jsx'
import { BuildTrade } from './BuildTrade.jsx'
import { CompanyTable } from './CompanyTable.jsx'
import { companiesTable } from './companyTable.utils.js'
import { coveredRows } from './book.utils.js'

// THE FORECAST VIEW ON THE NEW NETWORK (docs/design/network-ui.md — Roy, 2026-12-13): the heat map read near (swing) or far
// (long term), THE LISTS — Swing and Long term — with each row's horizon as a diagonal that fills with colour, an entity's
// page with its two charts and its questions by date (set or assessed), and the company page's setups — each horizon's and
// the combined plan — each with its odds (win / lose) and its own Build trade.

/** Near (swing) or far (long term): which the map is coloured by. */
export function WindowToggle({ window, onChange }) {
    return (
        <div className="cal-nav" role="group" aria-label="Read">
            {WINDOWS.map(w => (
                <button key={w.key} type="button" className={`cal-nav__btn${window === w.key ? ' cal-nav__btn--on' : ''}`} aria-pressed={window === w.key}
                    onClick={() => onChange(w.key)}>{w.label}</button>
            ))}
        </div>
    )
}
WindowToggle.propTypes = { window: PropTypes.string.isRequired, onChange: PropTypes.func.isRequired }

function NetTile({ row, onPick, whole = false }) {
    const w = tileOf(row.heat)
    const badge = callBadge(w), arrows = sizeArrows(row.heat)
    // The hand-picked photo, else the one the backend keeps for a new tile (media/photos.js: `row.photo`), else plain.
    const photo = heatmapPhoto(row.code) ?? row.photo ?? null
    return (
        <button type="button" className={`fm-tile fm-tile--${heatClass(w)}${whole ? ' fm-tile--whole' : ''}${photo ? ' fm-tile--photo' : ''}`} onClick={() => onPick(row.code)} data-code={row.code}
            style={photo ? { '--fm-photo': `url(${photo})` } : undefined} title={`${row.name}\n${readingText(row.heat)}`}>
            <span className="fm-tile__name">{row.name}</span>
            {/* How big the move, above the odds: one arrow per size likely, each way (sizeArrows). */}
            {arrows && (arrows.up > 0 || arrows.down > 0) && (
                <span className="fm-tile__size" aria-label={`Move size: ${arrows.up} of 3 up, ${arrows.down} of 3 down`}>
                    <span className="fm-tile__size-up">{'▲'.repeat(arrows.up)}</span>
                    <span className="fm-tile__size-down">{'▼'.repeat(arrows.down)}</span>
                </span>
            )}
            <span className="fm-tile__foot"><span className="fm-tile__move">{w ? `${pct(w.p_win)} / ${pct(w.p_lose)}` : '—'}</span></span>
            {badge && <span className={`fm-tile__badge fm-tile__badge--${badge === 'W' ? 'swing' : 'avoid'} fm-tile__badge--high`} aria-label={badge === 'W' ? 'Called to win' : 'Called to lose'}>{badge}</span>}
        </button>
    )
}
NetTile.propTypes = { row: PropTypes.object.isRequired, onPick: PropTypes.func.isRequired, whole: PropTypes.bool }

/** The heat map on the new network: the themes, then each sector — the sector as a whole first, its industries hottest first. */
export function NetworkMap({ net, onRetry, onPick, onCompany = null }) {
    const v = net.data
    if (!v) {
        return net.status === 'error'
            ? <p className="fm-note">Couldn’t load the map. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading…</p>
    }
    if (!v.week) return <p className="fm-note">No forecast yet.</p>
    return (
        <div className="fv-view">
            {/* THE HOUSE'S WEEKLY READ (Roy, 2026-12-14): the economy's and the world's stories, each opening its page. */}
            {v.house?.length > 0 && (
                <div className="fv-house" aria-label="The house’s weekly read">
                    {v.house.map(h => (
                        <article key={h.code} className="fv-house__read">
                            <h3 className="fm-sector__head"><button type="button" className="cal-link" onClick={() => onPick(h.code)}>{h.name}</button></h3>
                            <p className="fv-call">{h.text}</p>
                            <p className="fv-dim">The week of {dayText(h.week)}.</p>
                        </article>
                    ))}
                </div>
            )}
            <p className="fv-dim">The network of {dayText(v.week)}, {v.window === 'far' ? 'long term' : 'near term (swing)'} — each from its first effect.</p>
            {/* THE INDICES (Roy, 2026-12-14): an output of their sectors, the economy and the world. */}
            {v.indices?.length > 0 && (
                <div className="fm-sector fm-sector--indices" aria-label="The market">
                    <h3 className="fm-sector__head">The market</h3>
                    {/* Each opens its fund's page — the house's trade and setups on SPY, QQQ, IWM, DIA. */}
                    <div className="fm-grid">{v.indices.map(t => <NetTile key={t.code} row={t} onPick={code => (onCompany && t.symbol ? onCompany(t.symbol) : onPick(code))} />)}</div>
                </div>
            )}
            {v.themes?.length > 0 && (
                <div className="fm-sector fm-sector--themes" aria-label="Themes">
                    <h3 className="fm-sector__head">Themes</h3>
                    <div className="fm-grid">{v.themes.map(t => <NetTile key={t.code} row={t} onPick={onPick} />)}</div>
                </div>
            )}
            {networkBySector(v).map(s => (
                <div key={s.code} className="fm-sector" aria-label={s.name}>
                    <h3 className="fm-sector__head">{s.name}</h3>
                    <div className="fm-grid">
                        {s.heat !== undefined && <NetTile row={{ ...s, name: `${s.name} as a whole` }} onPick={onPick} whole />}
                        {s.tiles.map(t => <NetTile key={t.code} row={t} onPick={onPick} />)}
                    </div>
                </div>
            ))}
        </div>
    )
}
NetworkMap.propTypes = { net: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired, onCompany: PropTypes.func }

/**
 * THE LISTS (network-ui.md 1, 6 — Swing and Long term again, 2026-12-13): the house's live trades on its gated verdicts — a
 * row a horizon, nearest end first; `term` picks the list (swing: ending within the near window).
 */
export function TheList({ list, term, onRetry, onPick }) {
    if (!list.data) {
        return list.status === 'error'
            ? <p className="fm-note">Couldn’t load the list. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading the list…</p>
    }
    const rows = list.data.filter(r => (term === 'swing' ? r.term === 'swing' : r.term !== 'swing'))
    if (!rows.length) return <p className="fm-note">Nothing on the list right now.</p>
    return (
        <ul className="fm-cos fv-list-one" aria-label={term === 'swing' ? 'Swing' : 'Long term'}>
            {/* One row a name a term (Roy, 2026-12-13): its horizons in that term on it, nearest first. */}
            {rows.map(r => (
                <li key={`${r.symbol}|${r.term}`}>
                    <button type="button" className="fm-co fm-co--covered fv-list-one__row" onClick={() => onPick(r.symbol)} title="Open">
                        <span className="fm-co__sym"><CompanyLogo symbol={r.symbol} size={44} />{r.symbol}<OwnedBadge symbol={r.symbol} /></span>
                        <span className="fv-list-one__hs">
                            {(r.horizons ?? [r]).map(h => (
                                <span key={h.ends_on} className="fv-list-one__h">
                                    <span className={`floor-row__rating floor-row__rating--${nowClass(h)}`} title={nowTitle(h)}>{nowLabel(h)}</span>
                                    <span className="fv-diag" style={diagonalStyle(h.fill)} role="img" aria-label={`Horizon ${horizonText(h.months)}`} title={`Until ${dayText(h.ends_on)} — ${horizonText(h.months)}`} />
                                    <span className="fm-co__cov">until {dayText(h.ends_on)}</span>
                                    <span className="fm-co__cov">{h.pt != null ? `target $${h.pt}` : ''}{h.implied_pct != null ? ` (${h.implied_pct > 0 ? '+' : ''}${h.implied_pct}%)` : ''}</span>
                                    <span className="fv-heat__odds">{h.odds != null ? `odds ${pct(h.odds)}` : ''}</span>
                                </span>
                            ))}
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    )
}
TheList.propTypes = { list: PropTypes.object.isRequired, term: PropTypes.oneOf(['swing', 'long_term']).isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

/**
 * THE WARNINGS (Roy, 2026-12-14): a real chance of a LARGE fall (crisis) or a LARGE rise (upside) in a window, with what
 * carries it. Nothing when there is none.
 */
export function Warnings({ warnings }) {
    if (!warnings?.length) return null
    return (
        <div className="fv-warnings" role="note" aria-label="Warnings">
            {warnings.map(w => (
                <p key={`${w.kind}|${w.window}`} className={`fv-warning fv-warning--${w.kind}`}>
                    <b>{w.kind === 'crisis' ? 'Warning: a large fall' : 'A large rise'}</b> {w.window === 'near' ? 'near term (swing)' : 'long term'} — {pct(w.p)}
                    {w.rise > 0 && w.was != null && <span className="fv-dim"> (up from {pct(w.was)} last week)</span>}
                    {w.carried_by?.length > 0 && <><br /><span className="fv-dim">Carried by: {w.carried_by.join(' · ')}</span></>}
                </p>
            ))}
        </div>
    )
}
Warnings.propTypes = { warnings: PropTypes.array }

/**
 * AN ENTITY'S PAGE on the new network: its warnings and weekly story, what is happening (its NOW), its near and far charts
 * week by week, what is decided when — each question by its date, set or assessed — what moves it most, and its companies.
 */
export function EntityPage({ code, retry, book = null, onRetry, onCompany, onEntity, onName = null }) {
    const [page, setPage] = useState({ code: null, status: 'loading', data: null })
    useEffect(() => {
        let live = true
        setPage({ code, status: 'loading', data: null })
        forecastService.getEntity(code).then(
            d => { if (live) { setPage({ code, status: 'ok', data: d }); onName?.(d?.name ?? null) } },
            () => { if (live) setPage({ code, status: 'error', data: null }) },
        )
        return () => { live = false }
        // onName is the panel's setter — stable.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, retry])
    const p = page.code === code ? page.data : null
    if (page.status === 'error') return <p className="fm-note">Couldn’t load it. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    if (!p) return <p className="fm-note" role="status">Loading…</p>
    return (
        <div className="fm-industry">
            {p.parents?.length > 0 && (
                <div className="fv-tags" aria-label="Part of">{p.parents.map(x => <button key={x.code} type="button" className="fv-tag" onClick={() => onEntity(x.code)}>{x.name}</button>)}</div>
            )}
            <Warnings warnings={p.warnings} />
            {p.story?.text && (
                <section className="fv-sec">
                    <h3 className="fm-sector__head">The story</h3>
                    <p className="fv-call">{p.story.text}</p>
                    {p.story.week && <p className="fv-dim">Written for the week of {dayText(p.story.week)}.</p>}
                </section>
            )}
            <section className="fv-sec">
                <h3 className="fm-sector__head">What is happening</h3>
                {p.now?.length ? <ul className="fv-list">{p.now.map((n, i) => <li key={i}>{n.text}{n.as_of && <span className="fv-dim"> ({dayText(n.as_of)})</span>}</li>)}</ul>
                    : <p className="fm-note">Nothing written yet.</p>}
            </section>
            {/* The economy and the world have no forecast of their own: their weight is in what they push on the rest. */}
            {p.kind !== 'economy' && p.kind !== 'world' && (
                <section className="fv-sec">
                    <h3 className="fm-sector__head">The odds week by week</h3>
                    <p className="fv-dim">Near term (swing): {p.near ? readingText(p.near) : 'not clear'}. Long term: {p.far ? readingText(p.far) : 'not clear'}.</p>
                    <OddsChart path={p.path} near={p.near} far={p.far} />
                </section>
            )}
            <section className="fv-sec">
                <h3 className="fm-sector__head">What is decided when</h3>
                {p.decided?.length ? (
                    <ul className="fv-list">
                        {p.decided.map((q, i) => (
                            <li key={i}><b>{datedText(q)}</b> — {q.text}<br /><span className="fv-dim">{answersText(q)}</span></li>
                        ))}
                    </ul>
                ) : <p className="fm-note">No open questions on it.</p>}
            </section>
            {p.movers?.length > 0 && (
                <section className="fv-sec">
                    <h3 className="fm-sector__head">What moves it most</h3>
                    <ul className="fv-list">
                        {p.movers.map((m, i) => <li key={i} className={m.helps ? 'fv-story-up' : 'fv-story-down'}>{m.helps ? 'For' : 'Against'}: {m.text}{m.from && <span className="fv-dim"> (from {m.from})</span>}</li>)}
                    </ul>
                </section>
            )}
            <section className="fv-sec">
                <h3 className="fm-sector__head">Companies</h3>
                {/* The one company table (Roy, 2026-12-08): the house's trade beside each, the ones it trades first. */}
                {p.companies?.length ? <CompanyTable rows={companiesTable(p.companies, coveredRows(book?.data))} label="Companies" onPick={onCompany} />
                    : <p className="fm-note">No companies on file here.</p>}
            </section>
        </div>
    )
}
EntityPage.propTypes = { code: PropTypes.string.isRequired, retry: PropTypes.number, book: PropTypes.object, onRetry: PropTypes.func.isRequired,
    onCompany: PropTypes.func.isRequired, onEntity: PropTypes.func.isRequired, onName: PropTypes.func }

function PlanList({ plans, side }) {
    return (
        <ul className="fv-list">
            {plans.map((s, i) => (
                <li key={s.id ?? i}>
                    <b>{planName(i)}</b>{s.label ? ` — ${s.label.replace(/[.!]+$/, '')}.` : '.'} {planLine(s, side)}
                    {whenText(s.when, s.entry) ? ` ${whenText(s.when, s.entry)}` : ''}
                    {planOddsText(s.odds) && <span className="fv-setup__odds"> {planOddsText(s.odds)}</span>}
                    {' '}<span className="fv-dim">{s.filled ? `In since ${dayText(s.filled.date)} at $${s.filled.price}.` : s.valid_until ? `Stands until ${dayText(s.valid_until)}.` : ''}</span>
                </li>
            ))}
        </ul>
    )
}
PlanList.propTypes = { plans: PropTypes.array.isRequired, side: PropTypes.string }

/**
 * THE COMPANY PAGE'S SETUPS (network-ui.md 7): each horizon's setup and the combined plan apart, each with its odds and its
 * own Build trade, which opens the form under it.
 */
export function HouseSetupCards({ symbol, trade, setups = null }) {
    const [open, setOpen] = useState(null)
    const hs = (trade?.horizons ?? []).filter(h => h.verdict !== 'hold')
    if (!hs.length) return null
    const byEnd = new Map((setups?.horizons ?? []).map(h => [h.ends_on, h]))
    const cards = hs.map(h => ({ h, s: byEnd.get(h.ends_on) ?? null }))
    const card = (key, head, body, buildable) => (
        <div key={key} className="fv-sec fv-setup-card">
            <p className="fv-call"><b>{head}</b></p>
            {body}
            {buildable && (open === key
                ? <BuildTrade symbol={symbol} plan={key} label={head} onDone={() => setOpen(null)} />
                : <div className="fv-actions"><button type="button" className="floor-queued__btn" onClick={() => setOpen(key)}>Build trade</button></div>)}
        </div>
    )
    return (
        <>
            {cards.map(({ h, s }) => card(s?.key ?? h.ends_on, `${VERDICT_LABEL[h.verdict] ?? h.verdict} until ${dayText(h.ends_on)}`,
                !s ? <p className="fv-dim">No setup on it yet.</p>
                    : !s.setup ? <p className="fv-dim">No plan for now — {s.why}</p>
                    : <>{s.why && <p className="fv-call">{s.why}</p>}<PlanList plans={s.scenarios} side={s.side} />{relationText(s) && <p className="fv-dim">{relationText(s)}</p>}</>,
                Boolean(s?.setup && s.key)))}
            {setups?.combined && card('combined', `Both together — until ${dayText(setups.combined.ends_on)}`,
                <>
                    <p className="fv-dim">One position over the horizons: each part keeps its own stop and target, the risk split equally.</p>
                    <PlanList plans={setups.combined.parts} side={setups.combined.side} />
                </>, true)}
            {setups?.conflict && <p className="fv-dim">The horizons point opposite ways ({setups.conflict.map(c => `${c.side} until ${dayText(c.ends_on)}`).join(', ')}), so there is no combined plan.</p>}
        </>
    )
}
HouseSetupCards.propTypes = { symbol: PropTypes.string.isRequired, trade: PropTypes.object, setups: PropTypes.object }
