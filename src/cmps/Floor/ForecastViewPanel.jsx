import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { DetailPanel } from '../DetailPanel/DetailPanel.jsx'
import { useDetailPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { bookTiming, coveredRows, pageRow, ratingText, upsideText, bookOrigin, bookHandoff, BOOK_LABEL } from './book.utils.js'
import { headVerdict } from './houseTrade.utils.js'
import { WINDOWS, pct, pathMeta, heatClass, callBadge, callText, bySector, FLAG_WORDS, focusView, capText, leadText, oddsText, indexText, sectorsByNote, groupFlags, flagTag, FLAG_GROUP_SHOWN, heatRow, shortDay, KIND_WORD } from './forecastView.utils.js'
import { heatmapPhoto } from './heatmapPhotos.js'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { HouseTrade, HouseTradeMeta } from './HouseTrade.jsx'
import '../Radar/IndustryView.scss'

// THE FORECAST VIEW (docs/design/forecast-view.md §2; Roy, 2026-11-28) — the situation network's results for EVERY user,
// READ-ONLY. It replaced the Forecasts heat map (Pythia's) under the same menu entry and panel id, so a card that opens a
// company or an industry (`focus`) still lands here. Three levels in one panel, each replacing the last, with a back arrow:
//   the view     five tabs (Roy, 2026-11-28; Covered came from the deleted Hotlist, 2026-11-29): Heat map
//                (industries and themes, Near / Far) · The view (what's on the table — the week's note, what is moving,
//                the market, how to read it: the ONE place with explanations) · Swing · Long term (the house's lists
//                with the timing read) · Covered (every live coverage). No questions:
//                users do not see how it works.
//   an industry  its calls (Near / Far) and its companies (the network's own calls first)
//   a company    its call (its own, its industry's or a theme's), its place on the lists with the timing, how it moves,
//                and the house analyst's trade (the old coverage and its actions left on 2026-12-05 — §11)
// It is a forward test, untested — the page says so.

export const FORECAST_PANEL_ID = 'forecasts'
const TOP = { level: 'view' }
/** The view's tabs (Roy, 2026-11-28; Covered from the Hotlist, 2026-11-29; Event driven gone with Echo, 2026-11-30; Heating up ·
 * Cooling down, 2026-12-08), the map first. */
export const TABS = Object.freeze([
    { key: 'map', label: 'Heat map' }, { key: 'view', label: 'The view' }, { key: 'heating', label: 'Heating up' }, { key: 'cooling', label: 'Cooling down' },
    { key: 'swing', label: 'Swing' }, { key: 'long_term', label: 'Long term' }, { key: 'covered', label: 'Covered' },
])

export function ForecastViewPanel({ focus = null, onBuild = null }) {
    const { isOpen } = useDetailPanel(FORECAST_PANEL_ID)
    const isAdmin = Boolean(useAuth()?.isAdmin)
    const [view, setView] = useState(TOP)
    const [win, setWin] = useState('near')
    const [tab, setTab] = useState('map')
    const [data, setData] = useState({ status: 'idle', data: null })
    const [lists, setLists] = useState({ status: 'idle', data: null })
    // The whole book (Covered, and a covered name's Build): read the first time it is wanted while the panel is open.
    const [book, setBook] = useState({ status: 'idle', data: null })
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

    // The lists are their own, slower read (the house's book): the view never waits on them.
    useEffect(() => {
        if (!isOpen) return
        let live = true
        setLists(l => ({ status: 'loading', data: l.data }))
        forecastService.getLists().then(
            d => { if (live) setLists({ status: 'ok', data: d }) },
            () => { if (live) setLists(l => ({ status: 'error', data: l.data })) },
        )
        return () => { live = false }
    }, [isOpen, retry])

    // HEATING UP · COOLING DOWN (backend heating-cooling.md §5): a small read, on every open like the lists.
    const [heat, setHeat] = useState({ status: 'idle', data: null })
    useEffect(() => {
        if (!isOpen) return
        let live = true
        setHeat(h => ({ status: 'loading', data: h.data }))
        // Wrapped: a reader that throws before its promise only fails this read, never the panel.
        Promise.resolve().then(() => forecastService.getHeat()).then(
            d => { if (live) setHeat({ status: 'ok', data: d }) },
            () => { if (live) setHeat(h => ({ status: 'error', data: h.data })) },
        )
        return () => { live = false }
    }, [isOpen, retry])

    // The whole book — the Covered tab's, and the company page's Build for a covered name: read once it is wanted.
    const wantsBook = tab === 'covered' || view.level === 'company'
    // Asked once per open (and again on a retry): the ref, not the status, guards it — a status in the effect's own deps
    // would cancel the read it just started.
    const bookAsked = useRef(false)
    useEffect(() => { if (!isOpen) { bookAsked.current = false; setBook({ status: 'idle', data: null }) } }, [isOpen])
    useEffect(() => { bookAsked.current = false }, [retry])
    useEffect(() => {
        if (!isOpen || !wantsBook || bookAsked.current) return
        bookAsked.current = true
        let live = true, done = false
        setBook(b => ({ status: 'loading', data: b.data }))
        forecastService.getBook().then(
            d => { done = true; if (live) setBook({ status: 'ok', data: d }) },
            () => { done = true; if (live) setBook(b => ({ status: 'error', data: b.data })) },
        )
        // Left before it answered (another tab, the panel closed): ask again next time it is wanted.
        return () => { live = false; if (!done) bookAsked.current = false }
    }, [isOpen, wantsBook, retry])

    // A hand-off opens a desk IN the chat column — the one this panel covers — so it closes the panel first.
    const handOff = (fn) => fn && ((...args) => { closePanel(); fn(...args) })

    // Industries and companies already read while the panel is open — back and forth must not read them again (the drive
    // of 2026-11-28: back to an industry showed "Industry" while it was read again).
    const seen = useRef(new Map())
    useEffect(() => { if (!isOpen) seen.current.clear() }, [isOpen])
    useEffect(() => { seen.current.clear() }, [retry])
    const key = view.level === 'industry' ? `i:${view.code}` : view.level === 'company' ? `c:${view.symbol}` : null
    useEffect(() => {
        if (!isOpen || !key) return
        const kept = seen.current.get(key)
        if (kept) { setDetail({ key, status: 'ok', data: kept }); return }
        let live = true
        setDetail({ key, status: 'loading', data: null })
        const read = key.startsWith('i:') ? forecastService.getIndustry(key.slice(2)) : forecastService.getCompany(key.slice(2))
        read.then(
            d => { if (!live) return; seen.current.set(key, d); setDetail({ key, status: 'ok', data: d }) },
            () => { if (live) setDetail({ key, status: 'error', data: null }) },
        )
        return () => { live = false }
    }, [isOpen, key, retry])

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
        // THE HOUSE'S TRADE (prometheus-company-layer.md §9.6): the read carries `trade` — the house's view of the name.
        // (The old coverage, shown here before the trade, ended on 2026-12-05 — §11.)
        const hasTrade = Boolean(here.data && Object.prototype.hasOwnProperty.call(here.data, 'trade'))
        title = <span className="fv-title-co"><CompanyLogo symbol={view.symbol} size={60} />{view.symbol}</span>
        meta = hasTrade && here.data.trade ? <HouseTradeMeta trade={here.data.trade} /> : null
        actions = (
            <div className="cal-nav">
                {view.from ? back(view.from.name ?? 'Industry', { level: 'industry', code: view.from.code }) : back('Analysis', TOP)}
            </div>
        )
        // Its place on the lists is the lists' read (the client has it).
        const onList = ['swing', 'long_term'].map(b => ({ book: b, row: (lists.data?.[b] ?? []).find(r => r.symbol === view.symbol) })).find(x => x.row) ?? null
        // Build a setup: a name in the house's book goes to Mentor as the list it sits in (bookHandoff) — with the house's
        // trade, the row of the horizon the header shows (pageRow), not the first list's.
        const mine = coveredRows(book.data).filter(r => r.symbol === view.symbol)
        const inBook = pageRow(mine, hasTrade ? headVerdict(here.data.trade) : null) ?? (onList ? { ...onList.row, book: onList.book } : null)
        const build = onBuild && inBook ? handOff(() => onBuild(bookHandoff(inBook, inBook.book))) : null
        body = <CompanyStory story={here} list={onList ? { book: onList.book, ...onList.row } : null} onRetry={() => setRetry(n => n + 1)}
            onBuild={build} buildLabel={inBook ? `Build a ${BOOK_LABEL[inBook.book].toLowerCase()} setup` : null} />
    } else if (view.level === 'industry') {
        // The name while it loads: the tile it was opened from (the view's read has it), or the company's way back.
        const known = [...(d?.industries ?? []), ...(d?.themes ?? []), ...(d?.sector_rows ?? []).map(r => ({ ...r, name: `${r.name} as a whole` }))].find(r => r.code === view.code)?.name ?? null
        title = here.data?.row?.name ?? known ?? 'Industry'
        actions = <div className="cal-nav">{windows}{back('Analysis', TOP)}</div>
        body = <IndustryStory story={here} win={win} onRetry={() => setRetry(n => n + 1)}
            onPick={sym => setView({ level: 'company', symbol: sym, from: { code: view.code, name: here.data?.row?.name ?? null } })} />
    } else {
        title = 'Analysis'
        meta = d?.run ? <span>as of {d.run.as_of}</span> : null
        actions = (
            <div className="cal-nav">
                {tab === 'map' && windows}
                {tab === 'view' && isAdmin && d?.run && (
                    <button type="button" className="cal-nav__btn" onClick={writeNote} disabled={writing} title="Write this run's note now (one paid call)">
                        {writing ? 'Writing…' : 'Write the note'}
                    </button>
                )}
            </div>
        )
        const retryAll = () => setRetry(n => n + 1)
        const toCompany = sym => setView({ level: 'company', symbol: sym })
        body = (
            <>
                <div className="fv-tabs" role="tablist" aria-label="Analysis">
                    {TABS.map(t => (
                        <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`cal-nav__btn${tab === t.key ? ' cal-nav__btn--on' : ''}`}
                            onClick={() => setTab(t.key)}>{t.label}</button>
                    ))}
                </div>
                {tab === 'heating' || tab === 'cooling'
                    ? <HeatList heat={heat} dir={tab} onRetry={retryAll} onCompany={toCompany} onGroup={code => setView({ level: 'industry', code })} />
                    : tab === 'swing' || tab === 'long_term'
                    ? <BookList lists={lists} book={tab} onRetry={retryAll} onPick={toCompany} />
                    : tab === 'covered' ? <CoveredList book={book} onRetry={retryAll} onPick={toCompany} />
                    : (
                        <Loading data={data} onRetry={retryAll}>
                            {tab === 'map' ? <HeatMap d={d} win={win} onPick={code => setView({ level: 'industry', code })} />
                                : <TheView d={d} onIndustry={code => setView({ level: 'industry', code })} onCompany={toCompany} />}
                        </Loading>
                    )}
            </>
        )
    }

    return (
        <DetailPanel id={FORECAST_PANEL_ID} kicker="Analysis" title={title} meta={meta} actions={actions} className="cal-panel fm-panel fv-panel" container bare>
            <div ref={bodyRef}>{body}</div>
        </DetailPanel>
    )
}
ForecastViewPanel.propTypes = {
    // `{ symbol }` or `{ code }` — a fresh object per ask (a card pressed twice is two asks).
    focus:            PropTypes.object,
    // The hand-off to the chat (MainPage): a book name to Mentor (bookHandoff's candidate).
    onBuild:          PropTypes.func,
}

// ─── the four tabs (Roy, 2026-11-28: "Hit map · The view · Swing list · Long term list — explanations and wordings only
// at the view; keep it simple with the rest; users should not see questions") ───

function Loading({ data, onRetry, children }) {
    const d = data.data
    if (data.status === 'error' && !d) return <p className="fm-note">Couldn’t load the forecast. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    if (!d) return <p className="fm-note" role="status">Loading…</p>
    if (!d.run) return <p className="fm-note">No forecast yet.</p>
    return children
}
Loading.propTypes = { data: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, children: PropTypes.node }

/** A. The heat map — industries by sector and the themes, nothing to read but the tiles. */
function HeatMap({ d, win, onPick }) {
    return (
        <div className="fv-view">
            {d.themes?.length > 0 && (
                <div className="fm-sector fm-sector--themes" aria-label="Themes">
                    <h3 className="fm-sector__head">Themes</h3>
                    <div className="fm-grid">{d.themes.map(t => <Tile key={t.code} row={t} win={win} onPick={onPick} />)}</div>
                </div>
            )}
            {bySector(d.industries, d.sectors, win, d.sector_rows).map(s => (
                <div key={s.code} className="fm-sector" aria-label={s.name}>
                    <h3 className="fm-sector__head">{s.name}</h3>
                    <div className="fm-grid">
                        {/* The sector AS A WHOLE (its ETF), first: what moves the whole sector, apart from its industries. */}
                        {s.row && <Tile key={s.row.code} row={{ ...s.row, name: `${s.name} as a whole` }} win={win} onPick={onPick} whole />}
                        {s.tiles.map(t => <Tile key={t.code} row={t} win={win} onPick={onPick} />)}
                    </div>
                </div>
            ))}
        </div>
    )
}
HeatMap.propTypes = { d: PropTypes.object.isRequired, win: PropTypes.string.isRequired, onPick: PropTypes.func.isRequired }

/** A company named in the note: its symbol opens its story, the line says what lies ahead for it. */
function NoteName({ n, onCompany }) {
    return (
        <li className="fv-name">
            <button type="button" className="fv-name__sym" onClick={() => onCompany(n.symbol)} title="Open">{n.symbol}</button>
            <span className="fv-name__line">{n.line}</span>
        </li>
    )
}
NoteName.propTypes = { n: PropTypes.object.isRequired, onCompany: PropTypes.func.isRequired }

/**
 * The week's note as STORYLINES (Roy, 2026-11-29): a headline, the threads running in the world — each its story, how it
 * could go, what to watch, the companies in it and the industries it touches (open their tile) — then the companies the
 * house calls, each by what lies ahead.
 */
function Storylines({ note, onIndustry, onCompany }) {
    return (
        <div className="fv-note fv-story">
            {note.headline && <p className="fv-story__headline">{note.headline}</p>}
            {note.storylines.map((st, i) => (
                <article key={i} className="fv-story__thread" aria-label={st.title}>
                    <h4 className="fv-story__title">{st.title}</h4>
                    <p>{st.story}</p>
                    {st.could_go?.length > 0 && (
                        <>
                            <p className="fv-story__label">How it could go</p>
                            <ul className="fv-list">{st.could_go.map((x, j) => <li key={j}>{x}</li>)}</ul>
                        </>
                    )}
                    {st.watch && <p><span className="fv-story__label">Watch</span> {st.watch}</p>}
                    {st.names?.length > 0 && <ul className="fv-names" aria-label="Names in it">{st.names.map(n => <NoteName key={n.symbol} n={n} onCompany={onCompany} />)}</ul>}
                    {st.touches?.length > 0 && (
                        <div className="fv-tags" aria-label="Touches">
                            {st.touches.map(t => <button key={t.code} type="button" className="fv-tag" onClick={() => onIndustry(t.code)}>{t.name}</button>)}
                        </div>
                    )}
                </article>
            ))}
            {note.market && <p><b>The market.</b> {note.market}</p>}
            {note.companies?.length > 0 && (
                <article className="fv-story__thread" aria-label="Companies in focus">
                    <h4 className="fv-story__title">Companies in focus</h4>
                    <ul className="fv-names">{note.companies.map(n => <NoteName key={n.symbol} n={n} onCompany={onCompany} />)}</ul>
                </article>
            )}
        </div>
    )
}
Storylines.propTypes = { note: PropTypes.object.isRequired, onIndustry: PropTypes.func.isRequired, onCompany: PropTypes.func.isRequired }

/** B. The view — what's on the table, the market, and how to read the rest: the one place with words. */
function TheView({ d, onIndustry, onCompany }) {
    return (
        <div className="fv-view">
            <Section head="What’s on the table" line={`as of ${d.note?.as_of ?? d.run.as_of}`}>
                {d.note?.storylines?.length > 0 ? <Storylines note={d.note} onIndustry={onIndustry} onCompany={onCompany} /> : d.note ? (
                    // A note from before the storylines (2026-11-29): its four parts.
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
            </Section>
            {d.flags?.length > 0 && (
                <Section head="Moving this week">
                    {groupFlags(d.flags).map(g => <FlagGroup key={g.key} group={g} />)}
                </Section>
            )}
            {d.asked?.length > 0 && (
                // ASKED BY USERS (forecast-questions.md §6 4, 2026-11-29): the questions users built into the forecast — what
                // the house expects for each, never who asked. A company opens its page.
                <Section head="Asked by users">
                    <ul className="fv-names" aria-label="Asked by users">
                        {d.asked.map((a, i) => (a.kind === 'company'
                            ? <NoteName key={`c${a.symbol}`} n={{ symbol: a.symbol, line: `${a.name ? `${a.name} — ` : ''}the house's own read: ${callText(a.near)}` }} onCompany={onCompany} />
                            : (
                                <li key={`e${i}`} className="fv-name fv-name--q">
                                    <span className="fv-name__line"><b>{a.question}</b> — {a.answers.map(o => `${o.label} ${pct(o.p)}`).join(' · ')}{a.resolve_by ? ` (decided by ${a.resolve_by})` : ''}</span>
                                </li>
                            )))}
                    </ul>
                </Section>
            )}
            {d.market?.length > 0 && (
                <Section head="The market">
                    <p className="fv-call">How likely the events ahead push each index up or down on balance — not a price forecast. It weighs
                        shocks, not the market’s usual drift, so it leans to down. A large fall or rise is a move of the size a crisis or a rally makes.</p>
                    <div className="fv-indexes">{d.market.map(m => <IndexCard key={m.code} row={m} label={`${m.symbol ?? m.code} · ${m.name}`} />)}</div>
                </Section>
            )}
            {d.sector_rows?.length > 0 && (
                // THE SECTORS AS A WHOLE (coverage §5, §7): each by its ETF, the ones that say the most first; one opens its page.
                <Section head="Sectors as a whole">
                    <div className="fv-indexes">{sectorsByNote(d.sector_rows).map(r => <IndexCard key={r.code} row={r} label={`${r.name}${r.symbol ? ` · ${r.symbol}` : ''}`} onOpen={() => onIndustry(r.code)} />)}</div>
                </Section>
            )}
            <Section head="How to read it">
                <ul className="fv-list">
                    <li><b>Heat map</b> — each industry and theme, coloured by how the events ahead lean for it: green for, red against. W or L marks a
                        call: 60% or more to win or to lose. Near is the next 6 months, Far 6 to 24 months. The first tile of each sector is the sector
                        as a whole: what would move all of it. Open a tile for what drives it and its companies.</li>
                    <li><b>Heating up</b> and <b>Cooling down</b> — whose case is getting stronger or weaker, judged each day over its
                        last reads: industries, themes, sectors and companies, with the odds then and now and why. A sell getting stronger is heating up.</li>
                    <li><b>Swing</b> — the analyst’s Buys for the coming months; <b>Long term</b> — for the coming years. Beside each, the timing:
                        now, wait for a price, wait for the forecast to turn, or against.</li>
                    <li><b>Covered</b> — every company the analyst covers, with his rating and the upside to his target.</li>
                    <li>This is a forecast in test — untested, and not advice to buy or sell.</li>
                </ul>
            </Section>
        </div>
    )
}
TheView.propTypes = { d: PropTypes.object.isRequired, onIndustry: PropTypes.func.isRequired, onCompany: PropTypes.func.isRequired }

/** E. Covered companies — every live coverage, both books: the rating, the upside, where it came from. */
function CoveredList({ book, onRetry, onPick }) {
    if (!book.data) {
        return book.status === 'error'
            ? <p className="fm-note">Couldn’t load the covered companies. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading the covered companies…</p>
    }
    const rows = coveredRows(book.data)
    if (!rows.length) return <p className="fm-note">No covered companies yet.</p>
    return (
        <ul className="fm-cos" aria-label="Covered companies">
            {rows.map(r => {
                const from = bookOrigin(r)
                return (
                    <li key={`${r.book}:${r.symbol}`}>
                        <button type="button" className="fm-co fm-co--covered fv-row fv-row--odds" onClick={() => onPick(r.symbol)} title={from.title}>
                            <span className="fm-co__sym"><CompanyLogo symbol={r.symbol} size={44} />{r.symbol}</span><OwnedBadge symbol={r.symbol} />
                            <span className="fm-co__name">{r.name ?? r.industry ?? ''}</span>
                            <span className="fm-co__cov">{[ratingText(r), BOOK_LABEL[r.book]].filter(Boolean).join(' · ')}</span>
                            <Odds f={r.forecast} />
                            <span className="fm-co__cap" title="The analyst's price target against the last close">{upsideText(r) ? `${upsideText(r)} to target` : ''}</span>
                        </button>
                    </li>
                )
            })}
        </ul>
    )
}
CoveredList.propTypes = { book: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

/**
 * Heating up / Cooling down (heating-cooling.md §5; one mixed list per direction, Roy 2026-12-08): each row the base row, what
 * moved and the house's line; a company opens its page, a group its industry / theme page.
 */
function HeatList({ heat, dir, onRetry, onCompany, onGroup }) {
    const head = dir === 'heating' ? 'Heating up' : 'Cooling down'
    if (!heat.data) {
        return heat.status === 'error'
            ? <p className="fm-note">Couldn’t load {head.toLowerCase()}. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading…</p>
    }
    const rows = heat.data[dir] ?? []
    if (!heat.data.date) return <p className="fm-note">Not judged yet — the first read comes with the next trading morning.</p>
    if (!rows.length) return <p className="fm-note">{heat.data.none_why ?? `Nothing is ${head.toLowerCase()} today.`}</p>
    return (
        <>
            <p className="fv-dim fv-heat__as-of">Judged {shortDay(heat.data.date)}</p>
            <ul className="fm-cos fv-heat" aria-label={head}>
                {rows.map(x => {
                    const r = heatRow(x)
                    const co = x.kind === 'company'
                    return (
                        <li key={`${x.kind}:${x.key}`}>
                            <button type="button" className={`fm-co fm-co--covered fv-heat__row fv-heat__row--${dir}`} onClick={() => (co ? onCompany(x.symbol) : onGroup(x.key))} title="Open">
                                {co
                                    ? <span className="fm-co__sym"><CompanyLogo symbol={x.symbol} size={44} />{x.symbol}<OwnedBadge symbol={x.symbol} /></span>
                                    : <span className="fm-co__sym fv-heat__kind">{KIND_WORD[x.kind] ?? 'Group'}</span>}
                                <span className="fm-co__name">{x.name ?? ''}</span>
                                <span className="fm-co__cov">{r.base}</span>
                                <span className={`fv-heat__odds fv-heat__odds--${dir}`}>{r.odds}{r.setup ? ` · ${r.setup}` : ''}</span>
                                <span className="fv-heat__line">{x.line}</span>
                            </button>
                        </li>
                    )
                })}
            </ul>
        </>
    )
}
HeatList.propTypes = { heat: PropTypes.object.isRequired, dir: PropTypes.oneOf(['heating', 'cooling']).isRequired, onRetry: PropTypes.func.isRequired,
    onCompany: PropTypes.func.isRequired, onGroup: PropTypes.func.isRequired }

/** The network's odds on a row (its book's window) — "win 72%", or both when nothing is called. */
function Odds({ f }) {
    const o = oddsText(f)
    return <span className={o?.cls ?? 'fm-co__none'} title={o?.title}>{o?.text ?? ''}</span>
}
Odds.propTypes = { f: PropTypes.object }

/** C / D. A list — the names, the network's odds, the upside to the analyst's target, the timing. */
function BookList({ lists, book, onRetry, onPick }) {
    if (!lists.data) {
        return lists.status === 'error'
            ? <p className="fm-note">Couldn’t load the list. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
            : <p className="fm-note" role="status">Loading the list…</p>
    }
    const rows = lists.data[book] ?? []
    if (!rows.length) return <p className="fm-note">Nothing on this list right now.</p>
    return (
        <ul className="fm-cos">
            {rows.map(r => {
                const t = bookTiming(r)
                return (
                    <li key={r.symbol}>
                        <button type="button" className="fm-co fm-co--covered fv-row fv-row--odds" onClick={() => onPick(r.symbol)} title={t?.title ?? 'Open'}>
                            <span className="fm-co__sym"><CompanyLogo symbol={r.symbol} size={44} />{r.symbol}</span>
                            <span className="fm-co__name">{r.name ?? r.industry ?? ''}</span>
                            <Odds f={r.forecast} />
                            <span className="fm-co__cap" title="The analyst's price target against the last close">{upsideText(r) ? `${upsideText(r)} to target` : ''}</span>
                            <span className={t?.cls ?? 'fm-co__none'}>{t?.text ?? '—'}</span>
                        </button>
                    </li>
                )
            })}
        </ul>
    )
}
BookList.propTypes = { lists: PropTypes.object.isRequired, book: PropTypes.string.isRequired, onRetry: PropTypes.func.isRequired, onPick: PropTypes.func.isRequired }

/**
 * One kind of "Moving this week" (Roy, 2026-12-08): its head with the count, the first FLAG_GROUP_SHOWN, "show all" for the
 * rest — nothing dropped.
 */
function FlagGroup({ group }) {
    const [all, setAll] = useState(false)
    const shown = all ? group.flags : group.flags.slice(0, FLAG_GROUP_SHOWN)
    const more = group.flags.length - shown.length
    const plain = group.flags.every(f => !flagTag(f))
    return (
        <div className={`fv-flag-group fv-flag-group--${group.key}`}>
            <h4 className="fv-flag-group__head">{group.head} <span className="fv-flag-group__n">{group.flags.length}</span></h4>
            <ul className={`fv-flags${plain ? ' fv-flags--plain' : ''}`} aria-label={group.head}>
                {shown.map((f, i) => (
                    <li key={i} className={`fv-flag fv-flag--${f.kind}${f.real === 'noise' ? ' fv-flag--noise' : ''}`}>
                        {!plain && <span className="fv-flag__kind">{flagTag(f)}</span>}
                        <span className="fv-flag__line">{f.line ?? f.name}</span>
                    </li>
                ))}
            </ul>
            {(more > 0 || all) && group.flags.length > FLAG_GROUP_SHOWN && (
                <button type="button" className="fv-flag-group__more" onClick={() => setAll(a => !a)}>{all ? 'Show fewer' : `Show all ${group.flags.length}`}</button>
            )}
        </div>
    )
}
FlagGroup.propTypes = { group: PropTypes.shape({ key: PropTypes.string, head: PropTypes.string, flags: PropTypes.array }).isRequired }

function Section({ head, line = null, children }) {
    return (
        <section className="fv-sec">
            <h3 className="fm-sector__head">{head}{line && <span className="fm-sector__line">{line}</span>}</h3>
            {children}
        </section>
    )
}
Section.propTypes = { head: PropTypes.string.isRequired, line: PropTypes.string, children: PropTypes.node }

/**
 * An index or a sector as a whole (coverage §7): the next 6 months and 6–24 months out — up, down and the chance of a LARGE
 * move — and its crisis / upside flags with their line. No questions (Roy, 2026-11-28).
 */
function IndexCard({ row, label, onOpen = null }) {
    // A SECTOR's window is a windowView, as its heat-map tile's: the same colour (`heat`) and numbers (`lean`), so the card and
    // the tile never disagree. The market's is { up, down }: its own.
    const show = (w) => (w ? w.lean ?? w : null)
    const colour = row.near ? (typeof row.near.heat === 'number' ? row.near : { heat: (row.near.up ?? 0) - (row.near.down ?? 0) }) : null
    const body = (
        <>
            <span className="fv-index__name">{label}</span>
            {(row.flags ?? []).map((f, i) => <span key={i} className={`fv-index__badge fv-index__badge--${f.kind}`}>{FLAG_WORDS[f.kind]}{f.window === 'far' ? ' · 6–24 months' : ''}</span>)}
            <span className="fv-index__line"><b>Next 6 months:</b> {indexText(show(row.near), row.tail?.near)}</span>
            <span className="fv-index__line"><b>6–24 months:</b> {indexText(show(row.far), row.tail?.far)}</span>
            {(row.flags ?? []).filter(f => f.line).map((f, i) => <span key={`l${i}`} className="fv-index__why">{f.line}</span>)}
        </>
    )
    const cls = `fv-index fm-tile--${heatClass(colour)}`
    return onOpen
        ? <button type="button" className={cls} onClick={onOpen} data-code={row.code}>{body}</button>
        : <div className={cls} data-code={row.code}>{body}</div>
}
IndexCard.propTypes = { row: PropTypes.object.isRequired, label: PropTypes.string.isRequired, onOpen: PropTypes.func }

function Tile({ row, win, onPick, whole = false }) {
    const w = row[win]
    const badge = callBadge(w)
    // Its industry's photo under the heat colour (forecast-view.md §8e; the colour stays as it is).
    const photo = heatmapPhoto(row.code)
    return (
        <button type="button" className={`fm-tile fm-tile--${heatClass(w)}${whole ? ' fm-tile--whole' : ''}${photo ? ' fm-tile--photo' : ''}`} onClick={() => onPick(row.code)} data-code={row.code}
            style={photo ? { '--fm-photo': `url(${photo})` } : undefined}
            title={`${row.name}\n${callText(w)}`}>
            <span className="fm-tile__name">{row.name}</span>
            <span className="fm-tile__foot"><span className="fm-tile__move">{w ? `${pct((w.lean ?? w).p_win)} / ${pct((w.lean ?? w).p_lose)}` : '—'}</span></span>
            {badge && <span className={`fm-tile__badge fm-tile__badge--${badge === 'W' ? 'swing' : 'avoid'} fm-tile__badge--high`} aria-label={badge === 'W' ? 'Called to win' : 'Called to lose'}>{badge}</span>}
        </button>
    )
}
Tile.propTypes = { row: PropTypes.object.isRequired, win: PropTypes.string.isRequired, onPick: PropTypes.func.isRequired, whole: PropTypes.bool }

// ─── an industry and a company: simple — the call and what it is made of, no questions (Roy, 2026-11-28) ───

/** "Near (0–6 months): called to win, 70% · Far (6–24 months): no call — win 30%, lose 30%". */
const callsLine = (near, far) => `Near (0–6 months): ${callText(near)} · Far (6–24 months): ${callText(far)}`

function IndustryStory({ story, win, onRetry, onPick }) {
    if (story.status === 'error') return <p className="fm-note">Couldn’t load the industry. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    const s = story.data
    if (!s) return <p className="fm-note" role="status">Loading…</p>
    return (
        <div className="fm-industry">
            <p className="fv-call">{callsLine(s.row.near, s.row.far)}</p>
            <Section head="Companies">
                {!s.companies?.length ? <p className="fm-note">No companies on file here.</p> : (
                    <ul className="fm-cos">
                        {s.companies.map(c => (
                            <li key={c.symbol}>
                                <button type="button" className="fm-co fm-co--covered" onClick={() => onPick(c.symbol)} title="Open">
                                    <span className="fm-co__sym"><CompanyLogo symbol={c.symbol} size={44} />{c.symbol}</span><OwnedBadge symbol={c.symbol} />
                                    <span className="fm-co__name">{c.name ?? ''}</span>
                                    <span className="fm-co__cap">{capText(c.market_cap)}</span>
                                    <span className="fm-co__cov">{/* Its own odds, called or not (Roy, 2026-11-29: "I don't see the odds when below 60%"). */}{c.call?.[win] ? callText(c.call[win]) : ''}</span>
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

/**
 * THE STORY of a company as the network tells it (backend forecast.companyStory `story`; forecast-view.md §2b — Roy,
 * 2026-12-03: "what can develop for the good and what can develop for the bad"): the week's written paragraph, then what
 * could lift it and what could sink it — each answer with its chance, size, timing, date and why — and the open questions.
 * Shown only on the company's own page (a row's click).
 */
function StoryOf({ story, symbol }) {
    const line = (l) => (
        <li key={`${l.node_id}|${l.answer}`}>
            <span className="fv-q">{l.answer}</span> — {l.question}
            {l.under && <span className="fv-dim"> ({l.under})</span>}
            <br /><span className="fv-dim">{pathMeta(l)}</span>
            {l.why && <><br />{l.why}</>}
            {l.watch && <><br /><span className="fv-dim">Watch: {l.watch}</span></>}
        </li>
    )
    const side = (head, lines, cls, none) => (
        <Section head={head}>
            {lines?.length ? <ul className={`fv-list ${cls}`}>{lines.map(line)}</ul> : <p className="fm-note">{none}</p>}
        </Section>
    )
    return (
        <>
            <Section head="The story">
                {story.text
                    ? <><p className="fv-call">{story.text}</p>{story.written_on && <p className="fv-dim">Written {story.written_on} {story.by === 'prometheus' ? 'by the house’s analyst' : 'from the network’s questions'}.</p>}</>
                    : <p className="fm-note">The written story comes with the network’s next weekly read of {symbol}.</p>}
                {story.about?.[0]?.exposure && <p className="fv-dim">How the network reads it: {story.about[0].exposure}</p>}
            </Section>
            {side('What could lift it', story.up, 'fv-story-up', `Nothing the network asks would lift ${symbol} yet.`)}
            {side('What could sink it', story.down, 'fv-story-down', `Nothing the network asks would sink ${symbol} yet.`)}
            {story.questions?.length > 0 && (
                <Section head="The open questions">
                    <ul className="fv-list">
                        {story.questions.map(q => (
                            <li key={q.node_id}>
                                <span className="fv-q">{q.question}</span>
                                <br /><span className="fv-dim">{q.options.map(o => `${o.label} ${pct(o.p)}`).join(' · ')}{q.decided_by ? ` · decided by ${q.decided_by}` : ''}</span>
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
        </>
    )
}
StoryOf.propTypes = { story: PropTypes.object.isRequired, symbol: PropTypes.string.isRequired }

function CompanyStory({ story, list = null, onRetry, onBuild = null, buildLabel = null }) {
    const s = story.data
    // The house's trade, once the read has it (it carries `trade`, null when the house has none).
    const hasTrade = Boolean(s && Object.prototype.hasOwnProperty.call(s, 'trade'))
    const thesis = hasTrade
        ? <Section head="The house’s trade"><HouseTrade trade={s.trade} unread={s.trade_unread === true} setups={s.setups ?? null} /></Section>
        : null
    const t = list ? bookTiming(list) : null
    const forecast = !s
        ? (story.status === 'loading'
            ? <p className="fm-note" role="status">Loading…</p>
            : <p className="fm-note">No forecast on it. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>)
        : <p className="fv-call">Near (0–6 months): {leadText(s.lead?.near, s.odds?.near)} · Far (6–24 months): {leadText(s.lead?.far, s.odds?.far)}</p>
    return (
        <div className="fm-industry">
            <Section head="The outlook">{forecast}</Section>
            {/* The house's trade leads, right under the forecast it rests on; the analyst's old thesis stays last. */}
            {hasTrade && thesis}
            {s?.story && <StoryOf story={s.story} symbol={s.symbol} />}
            {list && (
                <Section head={list.book === 'swing' ? 'On the Swing list' : 'On the Long term list'}>
                    <p className="fv-call">{t ? t.line : 'No timing read yet.'}</p>
                </Section>
            )}
            {s?.measured && (s.measured.swing || s.measured.long) && (
                <Section head="How it moves">
                    {s.measured.swing && <p className="fv-call"><b>Swing.</b> {s.measured.swing}</p>}
                    {s.measured.long && <p className="fv-call"><b>Long term.</b> {s.measured.long}</p>}
                </Section>
            )}
            {!hasTrade && thesis}
            {onBuild && (
                <div className="fv-actions">
                    <button type="button" className="floor-queued__btn" onClick={onBuild} title="Build the trade with the trader, in the chat">{buildLabel ?? 'Build a setup'}</button>
                </div>
            )}
        </div>
    )
}
CompanyStory.propTypes = { story: PropTypes.object.isRequired, list: PropTypes.object, onRetry: PropTypes.func.isRequired, onBuild: PropTypes.func, buildLabel: PropTypes.string }
