import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { heatClass, callBadge, pct } from './forecastView.utils.js'
import { heatmapPhoto } from './heatmapPhotos.js'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { VERDICT_LABEL, dayText, planLine, planName, whenText, relationText } from './houseTrade.utils.js'
import { MONTHS, monthLabel, tileOf, readingText, networkBySector, diagonalStyle, horizonText, datedText, answersText, planOddsText } from './networkView.utils.js'
import { BuildTrade } from './BuildTrade.jsx'
import { CompanyTable } from './CompanyTable.jsx'
import { companiesTable } from './companyTable.utils.js'
import { coveredRows } from './book.utils.js'

// THE FORECAST VIEW ON THE NEW NETWORK (docs/design/network-ui.md — Roy, 2026-12-13): the heat map read on one dated
// timeline (a month picker, no near / far), THE ONE LIST with each row's horizon as a diagonal that fills with colour,
// an entity's page by its questions' dates (set or assessed), and the company page's setups — each horizon's and the
// combined plan — each with its odds (win / lose) and its own Build trade.

/**
 * AN ENTITY'S TIMELINE (network-ui.md 11): a row a month — its chance to rise and to fall by then, and its call — coloured as
 * the map is. `ends`: dates to mark (the house's horizons on a company): the first month reaching each says so.
 */
export function Timeline({ months, ends = [] }) {
    if (!months?.length) return <p className="fm-note">Not scored yet.</p>
    const marked = new Map()
    for (const e of [...ends].filter(Boolean).sort()) {
        const m = months.find(x => x.by >= e)
        if (m && !marked.has(m.by)) marked.set(m.by, e)
    }
    return (
        <ol className="fv-timeline" aria-label="The timeline">
            {months.map(m => (
                <li key={m.by} className={`fv-timeline__month fm-tile--${heatClass(tileOf({ heat: (m.p_win ?? 0) - (m.p_lose ?? 0) }))}`}>
                    <span className="fv-timeline__by">{dayText(m.by)}</span>
                    <span className="fv-timeline__odds">{readingText(m)}</span>
                    {marked.has(m.by) && <span className="fv-timeline__end">the trade’s horizon ends {dayText(marked.get(m.by))}</span>}
                </li>
            ))}
        </ol>
    )
}
Timeline.propTypes = { months: PropTypes.array, ends: PropTypes.array }

/** The month the map is read at. */
export function MonthPicker({ month, onChange }) {
    return (
        <div className="cal-nav" role="group" aria-label="Read at">
            {MONTHS.map(m => (
                <button key={m} type="button" className={`cal-nav__btn${month === m ? ' cal-nav__btn--on' : ''}`} aria-pressed={month === m}
                    onClick={() => onChange(m)} title={`What is decided by ${monthLabel(m)} from now`}>{monthLabel(m)}</button>
            ))}
        </div>
    )
}
MonthPicker.propTypes = { month: PropTypes.number.isRequired, onChange: PropTypes.func.isRequired }

function NetTile({ row, onPick, whole = false }) {
    const w = tileOf(row.heat)
    const badge = callBadge(w)
    const photo = heatmapPhoto(row.code)
    return (
        <button type="button" className={`fm-tile fm-tile--${heatClass(w)}${whole ? ' fm-tile--whole' : ''}${photo ? ' fm-tile--photo' : ''}`} onClick={() => onPick(row.code)} data-code={row.code}
            style={photo ? { '--fm-photo': `url(${photo})` } : undefined} title={`${row.name}\n${readingText(row.heat)}`}>
            <span className="fm-tile__name">{row.name}</span>
            <span className="fm-tile__foot"><span className="fm-tile__move">{w ? `${pct(w.p_win)} / ${pct(w.p_lose)}` : '—'}</span></span>
            {badge && <span className={`fm-tile__badge fm-tile__badge--${badge === 'W' ? 'swing' : 'avoid'} fm-tile__badge--high`} aria-label={badge === 'W' ? 'Called to win' : 'Called to lose'}>{badge}</span>}
        </button>
    )
}
NetTile.propTypes = { row: PropTypes.object.isRequired, onPick: PropTypes.func.isRequired, whole: PropTypes.bool }

/** The heat map on the new network: the themes, then each sector — the sector as a whole first, its industries hottest first. */
export function NetworkMap({ net, onRetry, onPick }) {
    const v = net.data
    if (!v) {
        return net.status === 'error'
            ? <p className="fm-note">Couldn’t load the map. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading…</p>
    }
    if (!v.week) return <p className="fm-note">No forecast yet.</p>
    return (
        <div className="fv-view">
            <p className="fv-dim">The network of {dayText(v.week)}, read at {monthLabel(v.month)} from now.</p>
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
NetworkMap.propTypes = { net: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

/** THE ONE LIST (network-ui.md 1, 6): the house's live trades on its gated verdicts — a row a horizon, nearest end first. */
export function TheList({ list, onRetry, onPick }) {
    if (!list.data) {
        return list.status === 'error'
            ? <p className="fm-note">Couldn’t load the list. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading the list…</p>
    }
    if (!list.data.length) return <p className="fm-note">Nothing on the list right now.</p>
    return (
        <ul className="fm-cos fv-list-one" aria-label="The list">
            {list.data.map(r => (
                <li key={`${r.symbol}|${r.ends_on}`}>
                    <button type="button" className="fm-co fm-co--covered fv-list-one__row" onClick={() => onPick(r.symbol)} title="Open">
                        <span className="fm-co__sym"><CompanyLogo symbol={r.symbol} size={44} />{r.symbol}<OwnedBadge symbol={r.symbol} /></span>
                        <span className={`floor-row__rating floor-row__rating--${r.verdict}`}>{VERDICT_LABEL[r.verdict] ?? r.verdict}</span>
                        <span className="fv-diag" style={diagonalStyle(r.fill)} role="img" aria-label={`Horizon ${horizonText(r.months)}`} title={`Until ${dayText(r.ends_on)} — ${horizonText(r.months)}`} />
                        <span className="fm-co__cov">until {dayText(r.ends_on)}</span>
                        <span className="fm-co__cov">{r.pt != null ? `target $${r.pt}` : ''}{r.implied_pct != null ? ` (${r.implied_pct > 0 ? '+' : ''}${r.implied_pct}%)` : ''}</span>
                        <span className="fv-heat__odds">{r.odds != null ? `odds ${pct(r.odds)}` : ''}</span>
                    </button>
                </li>
            ))}
        </ul>
    )
}
TheList.propTypes = { list: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

/**
 * AN ENTITY'S PAGE on the new network (network-ui.md 11): what is happening (its NOW), its timeline month by month, what is
 * decided when — each question by its date, set or assessed — what moves it most, and its companies.
 */
export function EntityPage({ code, month, retry, book = null, onRetry, onCompany, onEntity, onName = null }) {
    const [page, setPage] = useState({ code: null, status: 'loading', data: null })
    useEffect(() => {
        let live = true
        setPage({ code, status: 'loading', data: null })
        forecastService.getEntity(code, month).then(
            d => { if (live) { setPage({ code, status: 'ok', data: d }); onName?.(d?.name ?? null) } },
            () => { if (live) setPage({ code, status: 'error', data: null }) },
        )
        return () => { live = false }
        // onName is the panel's setter — stable.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [code, month, retry])
    const p = page.code === code ? page.data : null
    if (page.status === 'error') return <p className="fm-note">Couldn’t load it. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    if (!p) return <p className="fm-note" role="status">Loading…</p>
    return (
        <div className="fm-industry">
            {p.parents?.length > 0 && (
                <div className="fv-tags" aria-label="Part of">{p.parents.map(x => <button key={x.code} type="button" className="fv-tag" onClick={() => onEntity(x.code)}>{x.name}</button>)}</div>
            )}
            <section className="fv-sec">
                <h3 className="fm-sector__head">What is happening</h3>
                {p.now?.length ? <ul className="fv-list">{p.now.map((n, i) => <li key={i}>{n.text}{n.as_of && <span className="fv-dim"> ({dayText(n.as_of)})</span>}</li>)}</ul>
                    : <p className="fm-note">Nothing written yet.</p>}
            </section>
            <section className="fv-sec">
                <h3 className="fm-sector__head">The timeline</h3>
                <Timeline months={p.timeline} />
            </section>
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
EntityPage.propTypes = { code: PropTypes.string.isRequired, month: PropTypes.number.isRequired, retry: PropTypes.number, book: PropTypes.object, onRetry: PropTypes.func.isRequired,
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
