import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { DetailPanel } from '../DetailPanel/DetailPanel.jsx'
import { useDetailPanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { coveredRows } from './book.utils.js'
import { tradeTermLines, dayText } from './houseTrade.utils.js'
import { pct, pathMeta, focusView, heatRow, shortDay, KIND_WORD } from './forecastView.utils.js'
import { CompanyTable } from './CompanyTable.jsx'
import { tableRow } from './companyTable.utils.js'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { HouseTrade, HouseTradeMeta, BottomLine } from './HouseTrade.jsx'
import { NetworkMap, TheList, EntityPage, HouseSetupCards, WindowToggle, Warnings } from './NetworkView.jsx'
import { OddsChart } from './OddsChart.jsx'
import { DEFAULT_WINDOW } from './networkView.utils.js'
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
    // Swing and Long term (Roy, 2026-12-13: back to near / far): the house's trades by the length of their horizon.
    { key: 'swing', label: 'Swing' }, { key: 'long_term', label: 'Long term' }, { key: 'covered', label: 'Covered' },
])

// `onBuild` (the old hand-off of a book name to Mentor's chat) is unused since Build trade sits on each setup (network-ui.md 7);
// the prop stays until the Floor stops passing it (Mentor's chat retires in its own session).
export function ForecastViewPanel({ focus = null }) {
    const { isOpen } = useDetailPanel(FORECAST_PANEL_ID)
    const [view, setView] = useState(TOP)
    // Near (swing) or far (long term): which the map is coloured by (Roy, 2026-12-13).
    const [window, setWindow] = useState(DEFAULT_WINDOW)
    const [entityName, setEntityName] = useState(null)
    const [tab, setTab] = useState('map')
    const [data, setData] = useState({ status: 'idle', data: null })
    const [lists, setLists] = useState({ status: 'idle', data: null })
    // The whole book (Covered, and a covered name's Build): read the first time it is wanted while the panel is open.
    const [book, setBook] = useState({ status: 'idle', data: null })
    const [detail, setDetail] = useState({ key: null, status: 'idle', data: null })
    const [retry, setRetry] = useState(0)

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

    // THE ONE LIST (network-ui.md 1): its own read, the view never waits on it.
    useEffect(() => {
        if (!isOpen) return
        let live = true
        setLists(l => ({ status: 'loading', data: l.data }))
        forecastService.getList().then(
            d => { if (live) setLists({ status: 'ok', data: d }) },
            () => { if (live) setLists(l => ({ status: 'error', data: l.data })) },
        )
        return () => { live = false }
    }, [isOpen, retry])

    // THE MAP on the new network, coloured by the window picked.
    const [net, setNet] = useState({ status: 'idle', data: null })
    useEffect(() => {
        if (!isOpen) return
        let live = true
        setNet(n => ({ status: 'loading', data: n.data }))
        forecastService.getNetwork(window).then(
            d => { if (live) setNet({ status: 'ok', data: d }) },
            () => { if (live) setNet(n => ({ status: 'error', data: n.data })) },
        )
        return () => { live = false }
    }, [isOpen, window, retry])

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
    // The industry page too: its companies' trade cells are the book's (Roy, 2026-12-08: the one company table).
    const wantsBook = tab === 'covered' || view.level === 'company' || view.level === 'industry'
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


    // Industries and companies already read while the panel is open — back and forth must not read them again (the drive
    // of 2026-11-28: back to an industry showed "Industry" while it was read again).
    const seen = useRef(new Map())
    useEffect(() => { if (!isOpen) seen.current.clear() }, [isOpen])
    useEffect(() => { seen.current.clear() }, [retry])
    // The company's read (an industry's page reads itself — EntityPage).
    const key = view.level === 'company' ? `c:${view.symbol}` : null
    useEffect(() => {
        if (!isOpen || !key) return
        const kept = seen.current.get(key)
        if (kept) { setDetail({ key, status: 'ok', data: kept }); return }
        let live = true
        setDetail({ key, status: 'loading', data: null })
        const read = forecastService.getCompany(key.slice(2))
        read.then(
            d => { if (!live) return; seen.current.set(key, d); setDetail({ key, status: 'ok', data: d }) },
            () => { if (live) setDetail({ key, status: 'error', data: null }) },
        )
        return () => { live = false }
    }, [isOpen, key, retry])

    // Each step starts at its top (the panel body is one scroller across the levels).
    const bodyRef = useRef(null)
    useEffect(() => { bodyRef.current?.closest('.detail-panel__body')?.scrollTo?.(0, 0) }, [key, view.code])

    const d = data.data
    const here = detail.key === key ? detail : { key, status: 'loading', data: null }
    const back = (label, to) => <button type="button" className="cal-nav__btn" onClick={() => setView(to)}>‹ {label}</button>
    const windows = <WindowToggle window={window} onChange={setWindow} />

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
        // Build trade is on each setup now (network-ui.md 7) — the old Swing / Long term lists and their one Build went.
        body = <CompanyStory story={here} symbol={view.symbol} onRetry={() => setRetry(n => n + 1)} />
    } else if (view.level === 'industry') {
        // The name while it loads: the tile it was opened from (the view's read has it), or the company's way back.
        const nv = net.data
        const known = [...(nv?.industries ?? []), ...(nv?.themes ?? []), ...(nv?.sectors ?? [])].find(r => r.code === view.code)?.name ?? null
        title = known ?? entityName ?? 'Industry'
        actions = <div className="cal-nav">{back('Analysis', TOP)}</div>
        body = <EntityPage code={view.code} retry={retry} book={book} onRetry={() => setRetry(n => n + 1)} onName={setEntityName}
            onEntity={code => setView({ level: 'industry', code })}
            onCompany={sym => setView({ level: 'company', symbol: sym, from: { code: view.code, name: known ?? entityName } })} />
    } else {
        title = 'Analysis'
        meta = d?.week ? <span>the network of {dayText(d.week)}</span> : null
        actions = <div className="cal-nav">{tab === 'map' && windows}</div>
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
                    : tab === 'swing' || tab === 'long_term' ? <TheList list={lists} term={tab} onRetry={retryAll} onPick={toCompany} />
                    : tab === 'map' ? <NetworkMap net={net} onRetry={retryAll} onPick={code => setView({ level: 'industry', code })} onCompany={toCompany} />
                    : tab === 'covered' ? <CoveredList book={book} onRetry={retryAll} onPick={toCompany} />
                    : (
                        <Loading data={data} onRetry={retryAll}>
                            <TheView d={d} onIndustry={code => setView({ level: 'industry', code })} onCompany={toCompany} />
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
    if (!d.week) return <p className="fm-note">No forecast yet.</p>
    return children
}
Loading.propTypes = { data: PropTypes.object.isRequired, onRetry: PropTypes.func.isRequired, children: PropTypes.node }


/** An entity named in the view: a company or an index fund opens its page, the rest their entity page. */
function opener(x, { onIndustry, onCompany }) {
    if (x.symbol) return () => onCompany(x.symbol)
    if (/^C_/.test(x.code)) return () => onCompany(x.code.slice(2))
    return () => onIndustry(x.code)
}

/** One call or warning line: its name (opens it) and what it says. */
function NamedLine({ x, line, open }) {
    return (
        <li className="fv-name">
            <button type="button" className="fv-name__sym" onClick={open} title="Open">{x.name ?? x.code}</button>
            <span className="fv-name__line">{line}</span>
        </li>
    )
}
NamedLine.propTypes = { x: PropTypes.object.isRequired, line: PropTypes.string.isRequired, open: PropTypes.func.isRequired }

const SIZE_WORD = Object.freeze({ small: 'a small', medium: 'a medium', large: 'a large' })
const TERM_WORD = Object.freeze({ near: 'near term', far: 'long term' })

/**
 * B. The view on the NEW network (Roy, 2026-12-14: the old network is off): the economy's and the world's weekly reads, the
 * warnings of a large fall or rise, the week's calls near and long term — and how to read the rest. Each name opens its page.
 */
function TheView({ d, onIndustry, onCompany }) {
    const nav = { onIndustry, onCompany }
    const calls = (w) => [...(d.calls?.[w]?.up ?? []).map(x => ({ ...x, side: 'up' })), ...(d.calls?.[w]?.down ?? []).map(x => ({ ...x, side: 'down' }))]
    return (
        <div className="fv-view">
            <Section head="This week" line={`the network of ${dayText(d.week)}`}>
                {d.house?.length > 0 ? d.house.map(h => (
                    <article key={h.code} className="fv-house__read">
                        <h4 className="fv-story__title"><button type="button" className="cal-link" onClick={() => onIndustry(h.code)}>{h.name}</button></h4>
                        <p className="fv-call">{h.text}</p>
                    </article>
                )) : <p className="fm-note">The week’s reads are not written yet.</p>}
            </Section>
            {d.warnings?.length > 0 && (
                <Section head="Warnings">
                    <ul className="fv-names" aria-label="Warnings">
                        {d.warnings.map(x => <NamedLine key={`${x.code}:${x.warning}:${x.window}`} x={x} open={opener(x, nav)}
                            line={`${x.warning === 'crisis' ? 'Crisis' : 'Upside'} — ${pct(x.p)} chance of a large ${x.warning === 'crisis' ? 'fall' : 'rise'}, ${TERM_WORD[x.window]}${x.rise != null && x.rise > 0 ? `, up ${Math.round(x.rise * 100)} points this week` : ''}.`} />)}
                    </ul>
                </Section>
            )}
            {['near', 'far'].map(w => (
                <Section key={w} head={w === 'near' ? 'The calls — near term (swing)' : 'The calls — long term'}>
                    {calls(w).length ? (
                        <ul className="fv-names" aria-label={`The calls, ${TERM_WORD[w]}`}>
                            {calls(w).map(x => <NamedLine key={`${x.code}:${x.side}`} x={x} open={opener(x, nav)}
                                line={`${x.side === 'up' ? 'Up' : 'Down'}: ${pct(x.p)} chance of at least ${SIZE_WORD[x.size] ?? 'a'} ${x.side === 'up' ? 'rise' : 'fall'}.`} />)}
                        </ul>
                    ) : <p className="fm-note">No calls {TERM_WORD[w]} this week.</p>}
                </Section>
            ))}
            <Section head="How to read it">
                <ul className="fv-list">
                    <li><b>Heat map</b> — each industry and theme, coloured by how the events ahead lean for it: green for, red against. W or L marks a
                        call: 60% or more to win or to lose, and 40 points ahead of the other side. Each tile’s clock starts at its first event: near term (swing) is what acts in its first 6 months, long term what acts after; an event counts only while its effect lasts. The first tile of each sector is the sector
                        as a whole: what would move all of it. Open a tile for what drives it and its companies.</li>
                    <li><b>Heating up</b> and <b>Cooling down</b> — whose case is getting stronger or weaker, judged each day over its
                        last reads: industries, themes, sectors and companies, with the odds then and now and why. A sell getting stronger is heating up.</li>
                    <li><b>Swing</b> — the house’s Buys whose horizon ends within 6 months; <b>Long term</b> — those ending later. The bar shows how long each horizon is.</li>
                    <li><b>Covered</b> — every name the house trades, each horizon with its verdict and the move to its target.</li>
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
    // The one company table (Roy, 2026-12-08); both books mixed, so each trade says which.
    return <CompanyTable rows={rows.map(r => tableRow(r))} label="Covered companies" onPick={onPick} showBook />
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


function Section({ head, line = null, children }) {
    return (
        <section className="fv-sec">
            <h3 className="fm-sector__head">{head}{line && <span className="fm-sector__line">{line}</span>}</h3>
            {children}
        </section>
    )
}
Section.propTypes = { head: PropTypes.string.isRequired, line: PropTypes.string, children: PropTypes.node }


// ─── an industry and a company: simple — the call and what it is made of, no questions (Roy, 2026-11-28) ───

/** The two opening lines (Roy, 2026-12-08, everywhere): "Near term: win x%, lose y%" / "Long term: win …, lose …". */


/**
 * THE STORY as the network tells it (forecast-view.md §2b — Roy, 2026-12-03: "what can develop for the good and what can
 * develop for the bad"), in two pieces so a page can put its charts (and a company its trade and setup) between them:
 * the written paragraph (StoryText), then what could lift it and what could sink it (StoryPaths). No open questions.
 */
function StoryText({ story, name }) {
    return (
        <Section head="The story">
            {story.text
                ? <><p className="fv-call">{story.text}</p>{story.written_on && <p className="fv-dim">Written {story.written_on} {story.by === 'prometheus' ? 'by the house’s analyst' : 'from the network’s questions'}.</p>}</>
                : <p className="fm-note">The written story comes with the network’s next weekly read of {name}.</p>}
            {story.about?.[0]?.exposure && <p className="fv-dim">How the network reads it: {story.about[0].exposure}</p>}
        </Section>
    )
}
StoryText.propTypes = { story: PropTypes.object.isRequired, name: PropTypes.string.isRequired }

/** What could lift it and what could sink it. No open questions (Roy, 2026-12-08: "no questions"). */
function StoryPaths({ story, name }) {
    const symbol = name
    const line = (l) => (
        <li key={`${l.node_id ?? l.question}|${l.answer}`}>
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
            {side('What could lift it', story.up, 'fv-story-up', `Nothing the network asks would lift ${symbol} yet.`)}
            {side('What could sink it', story.down, 'fv-story-down', `Nothing the network asks would sink ${symbol} yet.`)}
        </>
    )
}
StoryPaths.propTypes = { story: PropTypes.object.isRequired, name: PropTypes.string.isRequired }

function CompanyStory({ story, symbol, onRetry }) {
    const s = story.data
    // The house's trade, once the read has it (it carries `trade`, null when the house has none).
    const hasTrade = Boolean(s && Object.prototype.hasOwnProperty.call(s, 'trade'))
    if (!s) {
        return story.status === 'loading'
            ? <p className="fm-note" role="status">Loading…</p>
            : <p className="fm-note">No forecast on it. <button type="button" className="cal-link" onClick={onRetry}>Try again</button></p>
    }
    const setups = hasTrade && s.trade ? <HouseSetupCards symbol={symbol} trade={s.trade} setups={s.setups ?? null} /> : null
    // THE ORDER (Roy, 2026-12-08): the bottom line · the lines · the story · the odds week by week · the trade · the setup ·
    // what could lift / sink it. With the house's trade the lines are HIS odds per horizon — the one result. The two charts
    // are the network's near (swing) and far (long term), a point a week (Roy, 2026-12-13); a company the gate kept closed
    // shows its first read industry's / theme's, said so.
    return (
        <div className="fm-industry">
            {hasTrade && s.trade && <BottomLine trade={s.trade} setups={s.setups ?? null} />}
            <Warnings warnings={s.warnings} />
            {hasTrade && s.trade?.horizons?.length > 0 && <div className="fv-terms">{tradeTermLines(s.trade).map(l => <p key={l} className="fv-call fv-term">{l}</p>)}</div>}
            {s.story && <StoryText story={s.story} name={s.symbol} />}
            <Section head="The odds week by week">
                {s.read === false && (s.from
                    ? <p className="fv-dim">The network did not read {s.symbol} this week; this is {s.from.name}’s, the {s.from.kind === 'theme' ? 'theme' : 'industry'} it sits in.</p>
                    : <p className="fv-dim">The network did not read {s.symbol} this week, nor anything it sits in.</p>)}
                <OddsChart path={s.path} near={s.near} far={s.far} />
            </Section>
            {hasTrade && <Section head="The house’s trade"><HouseTrade trade={s.trade} unread={s.trade_unread === true} /></Section>}
            {setups && <Section head="The setup">{setups}</Section>}
            {s.story && <StoryPaths story={s.story} name={s.symbol} />}
            {s?.measured && (s.measured.swing || s.measured.long) && (
                <Section head="How it moves">
                    {s.measured.swing && <p className="fv-call"><b>Swing.</b> {s.measured.swing}</p>}
                    {s.measured.long && <p className="fv-call"><b>Long term.</b> {s.measured.long}</p>}
                </Section>
            )}
        </div>
    )
}
CompanyStory.propTypes = { story: PropTypes.object.isRequired, symbol: PropTypes.string.isRequired, onRetry: PropTypes.func.isRequired }
