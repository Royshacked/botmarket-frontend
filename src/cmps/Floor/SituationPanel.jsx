import { useEffect, useRef, useState } from 'react'
import PropTypes from 'prop-types'
import { DetailPanel } from '../DetailPanel/DetailPanel.jsx'
import { useDetailPanel } from '../DetailPanel/detailPanel.store.js'
import { situationService } from '../../services/situation/situation.service.remote.js'
import { apiError } from '../../services/http.service.js'
import { MermaidDiagram } from './MermaidDiagram.jsx'
import {
    pct, usd, SECTION_LABEL, DECISION_LABEL, REASON_LABEL, TREE_LABEL,
    drawn, treesOf, treeDiagram, crossDiagram, endsOf, treeTitle, industryTable, themeName, inWindow, hasFar, isLong, WINDOWS, historyLines,
    partTitle, optionsLine, effectsLine,
    layersOf, nodesForLayer, droppedByLayer, layerOf, treeKey, LAYER_LABEL, SECTOR_SECTION_LABEL, outcomesLine,
} from './situation.utils.js'
import './SituationPanel.scss'

// THE SITUATION NETWORK'S BOARD (docs/design/situation-network.md §11.6; Roy, 2026-11-23: "I want to see the diagrams and
// probabilities — so I have access to the way it thinks"). Allow-listed users only (Roy and Marce during the forward
// test): the Menu lists it only for them, and the server answers 404 to anyone else.
//
// Six tabs: the NETWORK (the dated state, the connections between trees, a diagram per tree), the QUESTIONS (every node
// with its numbers, its reasoning, its history; Roy can override), the INDUSTRIES (chances over every path, the branches
// behind them, early warnings, would-be entries), the COMPANIES (the company parts: their companies, calls and
// questions; layers §8.6), the UPDATES (what each run decided, the dropped list, outside events,
// the runs) and the SCORECARD (the forward test against its declared rule). A forward test: nothing here is advice.
//
// THE LAYERS (situation-network-layers.md): a macro layer and one per sector under it. The network and the questions
// are shown for all of them, or for one layer — a sector with the questions linked to it from other layers.

export const SITUATION_PANEL_ID = 'situation'
const TABS = [['network', 'Network'], ['questions', 'Questions'], ['industries', 'Industries'], ['companies', 'Companies'], ['updates', 'Updates'], ['scorecard', 'Scorecard']]

export function SituationPanel() {
    const { isOpen } = useDetailPanel(SITUATION_PANEL_ID)
    const [tab, setTab] = useState('network')
    const [data, setData] = useState({ status: 'idle', run: null })
    const [retry, setRetry] = useState(0)
    const [layer, setLayer] = useState('all')

    useEffect(() => {
        if (!isOpen) return
        let live = true
        setData(d => ({ ...d, status: d.run ? 'ok' : 'loading' }))
        situationService.getLatest().then(
            r => { if (live) setData({ status: 'ok', run: r }) },
            e => { if (live) setData({ status: 'error', run: null, error: apiError(e, 'Could not load the network') }) },
        )
        return () => { live = false }
    }, [isOpen, retry])

    const r = data.run
    const title = r?.run ? `${r.run.kind} run of ${r.run.as_of}` : 'Situation network'
    const actions = (
        <div className="cal-nav" role="tablist" aria-label="Situation view">
            {TABS.map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k}
                    className={`cal-nav__btn${tab === k ? ' cal-nav__btn--on' : ''}`} onClick={() => setTab(k)}>{label}</button>
            ))}
        </div>
    )

    return (
        <DetailPanel id={SITUATION_PANEL_ID} kicker="Situation network · forward test" title={title} actions={actions} className="situation" container bare>
            {data.status === 'loading' && <p className="situation__note">Loading…</p>}
            {data.status === 'error' && <p className="situation__note">{data.error} <button type="button" className="situation__link" onClick={() => setRetry(n => n + 1)}>Try again</button></p>}
            {data.status === 'ok' && !r?.run && <p className="situation__note">The network has not been built yet. It builds on its own once the loop is on (SITUATION_NETWORK).</p>}
            {data.status === 'ok' && r?.run && (
                <div className="situation__body">
                    {(tab === 'network' || tab === 'questions') && <LayerPicker run={r} layer={layer} onPick={setLayer} />}
                    {tab === 'network' && <NetworkTab run={r} layer={layer} />}
                    {tab === 'questions' && <QuestionsTab run={r} layer={layer} onChanged={() => setRetry(n => n + 1)} />}
                    {tab === 'industries' && <IndustriesTab run={r} />}
                    {tab === 'companies' && <CompaniesTab run={r} />}
                    {tab === 'updates' && r.canOverride && <RunNow onDone={() => setRetry(n => n + 1)} />}
                    {tab === 'updates' && <FlagsList />}
                    {tab === 'updates' && <UpdatesTab run={r} />}
                    {tab === 'scorecard' && <ScorecardTab />}
                </div>
            )}
        </DetailPanel>
    )
}

/** Run the network now (the admin): a fresh build or the weekly update, after a confirm; the server runs it. */
const RUN_POLL_MS = 15000
const RUN_KINDS = {
    weekly: { label: 'Weekly update', ask: 'Update the current questions with the news since the last run. About $3, several minutes.' },
    build: { label: 'Fresh build', ask: 'Start over: new questions replace the open ones, which stay only as history with your numbers on them. Answered questions whose effects still run are kept. About $10, up to an hour. It can use up the week’s budget, so event updates may wait.' },
}
export function RunNow({ onDone }) {
    const [st, setSt] = useState(null)
    const [ask, setAsk] = useState(null)
    const [msg, setMsg] = useState(null)
    const [tries, setTries] = useState(0)
    const wasRunning = useRef(false)
    const running = st?.running ?? null
    useEffect(() => {
        let live = true
        situationService.runStatus().then(x => {
            if (!live) return
            setSt(x)
            if (wasRunning.current && !x.running) onDone()
            wasRunning.current = Boolean(x.running)
        }, e => { if (live) setMsg(apiError(e, 'Could not read the run')) })
        const t = setTimeout(() => setTries(n => n + 1), RUN_POLL_MS)
        return () => { live = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tries])
    async function start() {
        const kind = ask
        setAsk(null); setMsg(null)
        try {
            await situationService.runNow(kind)
            wasRunning.current = true
            setSt(s => ({ ...s, running: { kind, since: null } }))
        } catch (e) { setMsg(apiError(e, 'Could not start it')) }
    }
    const last = st?.last
    return (
        <div className="situation__form">
            {running ? <p className="situation__note">Running now: {RUN_KINDS[running.kind]?.label ?? running.kind}. You can close this; it goes on.</p> : ask ? (
                <>
                    <p className="situation__note">{RUN_KINDS[ask].ask}</p>
                    <button type="button" className="situation__link" onClick={start}>Run it</button>
                    <button type="button" className="situation__link" onClick={() => setAsk(null)}>Cancel</button>
                </>
            ) : Object.entries(RUN_KINDS).map(([k, x]) => <button key={k} type="button" className="situation__link" disabled={!st} onClick={() => setAsk(k)}>Run now: {x.label}</button>)}
            {!running && last && <p className="situation__dim">Last run by hand: {RUN_KINDS[last.kind]?.label ?? last.kind}, {last.finished_at ? (last.ok ? `saved, ${usd(last.cost_usd)}` : `failed: ${last.reason}`) : 'started and did not finish'}.</p>}
            {msg && <p className="situation__dim">{msg}</p>}
        </div>
    )
}
RunNow.propTypes = { onDone: PropTypes.func.isRequired }

/** The layer filter: all, macro, or one sector (only the layers this run has). */
function LayerPicker({ run, layer, onPick }) {
    const layers = layersOf(run.nodes)
    if (layers.length < 2) return null
    return (
        <div className="cal-nav situation__layers" role="tablist" aria-label="Layer">
            {[['all', drawn(run.nodes).length], ...layers].map(([k, n]) => (
                <button key={k} type="button" role="tab" aria-selected={layer === k} className={`cal-nav__btn${layer === k ? ' cal-nav__btn--on' : ''}`} onClick={() => onPick(k)}>
                    {k === 'all' ? 'All' : LAYER_LABEL(k)} <span className="situation__dim">{n}</span>
                </button>
            ))}
        </div>
    )
}
LayerPicker.propTypes = { run: PropTypes.object.isRequired, layer: PropTypes.string.isRequired, onPick: PropTypes.func.isRequired }

function NetworkTab({ run, layer = 'all' }) {
    const nodes = nodesForLayer(run.nodes, run.links, layer)
    const cross = crossDiagram(nodes, run.links)
    const [open, setOpen] = useState(null)
    const sector = layer !== 'all' && layer !== 'macro' ? (run.sector_states ?? []).find(x => x.sector === layer) : null
    const state = sector ?? run.state
    const labels = sector ? SECTOR_SECTION_LABEL : SECTION_LABEL
    return (
        <>
            <section className="situation__sec">
                <h3 className="situation__h">{sector ? `${LAYER_LABEL(layer)} · its state` : 'The current state'} · {state?.as_of ?? run.run.as_of}</h3>
                {Object.entries(labels).map(([k, label]) => {
                    const items = state?.sections?.[k] ?? []
                    return (
                        <div key={k} className="situation__state">
                            <button type="button" className="situation__fold" aria-expanded={open === k} onClick={() => setOpen(o => (o === k ? null : k))}>
                                {label} <span className="situation__dim">({items.length})</span>
                            </button>
                            {open === k && (
                                <ul className="situation__items">
                                    {items.map((it, i) => (
                                        <li key={i}><span className={`situation__tag situation__tag--${it.tag}`}>{it.tag}</span> {it.text}
                                            <span className="situation__src"> — {it.source}, {it.as_of}</span></li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )
                })}
            </section>
            <section className="situation__sec">
                <h3 className="situation__h">Connections between the trees</h3>
                {cross ? <MermaidDiagram code={cross} label="Connections between the trees" /> : <p className="situation__note">No link crosses a tree in this run.</p>}
            </section>
            {treesOf(nodes).map(([tree, ns]) => {
                const { title, note } = treeTitle(tree, ns), ends = endsOf(ns)
                return (
                    <section key={tree} className="situation__sec">
                        <h3 className="situation__h">{title} <span className="situation__dim">({ns.length}){note ? ` · ${note}` : ''}</span></h3>
                        <MermaidDiagram code={treeDiagram(ns, run.links)} label={`The ${TREE_LABEL(tree)} tree`} />
                        {ends.length > 0 && (
                            <details className="situation__ends">
                                <summary className="situation__dim">Ends here ({ends.length})</summary>
                                <ul className="situation__items">{ends.map(e => <li key={`${e.node_id}|${e.label}`}><b>{e.label}</b> <span className="situation__dim">({e.question})</span> — {e.reason}</li>)}</ul>
                            </details>
                        )}
                    </section>
                )
            })}
        </>
    )
}
NetworkTab.propTypes = { run: PropTypes.object.isRequired, layer: PropTypes.string }

function QuestionsTab({ run, layer = 'all', onChanged }) {
    const [openId, setOpenId] = useState(null)
    const nodes = drawn(run.nodes).filter(n => layer === 'all' || layerOf(n) === layer)
    return (
        <table className="situation__table">
            <thead><tr><th>Question</th><th>Tree</th><th>Numbers</th><th>Resolve by</th></tr></thead>
            <tbody>
                {nodes.map(n => (
                    <QuestionRow key={n.node_id} n={n} run={run} open={openId === n.node_id} onToggle={() => setOpenId(id => (id === n.node_id ? null : n.node_id))} onChanged={onChanged} />
                ))}
            </tbody>
        </table>
    )
}
QuestionsTab.propTypes = { run: PropTypes.object.isRequired, layer: PropTypes.string, onChanged: PropTypes.func.isRequired }

function QuestionRow({ n, run, open, onToggle, onChanged }) {
    const [history, setHistory] = useState(null)
    const [form, setForm] = useState(null)
    const [msg, setMsg] = useState(null)
    useEffect(() => {
        if (!open) return
        let live = true
        situationService.getNodeHistory(n.node_id).then(h => { if (live) setHistory(h) }, () => { if (live) setHistory([]) })
        return () => { live = false }
    }, [open, n.node_id])
    const into = run.links.filter(l => l.to.node_id === n.node_id)
    const outOf = run.links.filter(l => l.from.node_id === n.node_id)
    const q = (id) => run.nodes.find(x => x.node_id === id)?.question ?? '—'
    async function save() {
        setMsg(null)
        try {
            const p = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v) / 100]))
            await situationService.override(n.node_id, p)
            setForm(null); setMsg('Saved — a new run carries your numbers.'); onChanged()
        } catch (e) { setMsg(apiError(e, 'Could not save')) }
    }
    const [why, setWhy] = useState(null)
    async function reopen() {
        setMsg(null)
        try {
            await situationService.reopen(n.node_id, why.trim())
            setWhy(null); setMsg('Reopened — a new run has it open again; the next weekly gives its answers follow-ups.'); onChanged()
        } catch (e) { setMsg(apiError(e, 'Could not reopen')) }
    }
    return (
        <>
            <tr className={`situation__row situation__row--${n.status === 'resolved' ? 'resolved' : n.kind}`} onClick={onToggle} aria-expanded={open}>
                <td>{n.question}{n.set_by === 'roy' && <span className="situation__chip">yours</span>}{n.origin && n.origin !== layerOf(n) && <span className="situation__chip">from {LAYER_LABEL(n.origin)}</span>}{n.status === 'live' && isLong(n, run.run.as_of) && <span className="situation__chip">long</span>}{(run.run.stats?.long?.unlinked ?? []).includes(n.node_id) && <span className="situation__chip situation__chip--warn" title="No near question moves it on the way">no checkpoint</span>}{(n.woken ?? []).length > 0 && <span className="situation__chip situation__chip--warn">woken</span>}</td>
                <td className="situation__dim">{TREE_LABEL(treeKey(n))}</td>
                <td>{n.options.map(o => (
                    <span key={o.key} className={`situation__opt${o.dormant ? ' situation__opt--dormant' : ''}`}>
                        <span className="situation__bar" style={{ width: `${Math.round(o.p * 100)}%` }} />{o.label} {pct(o.p)}
                    </span>
                ))}</td>
                <td className="situation__dim">{n.status === 'resolved' ? `resolved: ${n.resolved?.option}${n.resolved?.unforeseen ? ' ⚑ not foreseen' : ''}` : n.resolve_by ?? '—'}</td>
            </tr>
            {open && (
                <tr className="situation__detail"><td colSpan={4}>
                    {n.reasoning && <p><b>Reasoning.</b> {n.reasoning}</p>}
                    {n.options.filter(o => o.signpost).map(o => <p key={o.key} className="situation__dim">Signpost for “{o.label}”: {o.signpost}</p>)}
                    {(n.woken ?? []).map((w, i) => <p key={i} className="situation__warn">Woke on {w.on}: {w.option} — {w.evidence}</p>)}
                    {into.length > 0 && <p><b>Moved by:</b> {into.map(l => `${q(l.from.node_id)} → ${l.from.option} ${l.shift > 0 ? 'raises' : 'lowers'} ${l.to.option}`).join('; ')}</p>}
                    {outOf.length > 0 && <p><b>Moves:</b> {outOf.map(l => `${l.from.option} ${l.shift > 0 ? 'raises' : 'lowers'} “${q(l.to.node_id)}” → ${l.to.option}`).join('; ')}</p>}
                    <p><b>History:</b></p>
                    {history == null ? <p className="situation__dim">Loading…</p> : (
                        <ul className="situation__items">{historyLines(history).map(h => <li key={h.key}>{h.when} · {h.kind}{h.by === 'roy' ? ' · yours' : ''}: {h.text}</li>)}</ul>
                    )}
                    {run.canOverride && n.status === 'live' && (form ? (
                        <div className="situation__form" onClick={e => e.stopPropagation()}>
                            {n.options.map(o => (
                                <label key={o.key}>{o.label} <input type="number" min="0" max="100" value={form[o.key]} onChange={e => setForm(f => ({ ...f, [o.key]: e.target.value }))} />%</label>
                            ))}
                            <button type="button" className="situation__link" onClick={save}>Save my numbers</button>
                            <button type="button" className="situation__link" onClick={() => setForm(null)}>Cancel</button>
                        </div>
                    ) : (
                        <button type="button" className="situation__link" onClick={e => { e.stopPropagation(); setForm(Object.fromEntries(n.options.map(o => [o.key, Math.round(o.p * 100)]))) }}>Override these numbers</button>
                    ))}
                    {/* A WRONG ANSWER (Roy, 2026-11-27): reopened with its last odds, its grading undone; a reason is required. */}
                    {run.canOverride && n.status === 'resolved' && (why != null ? (
                        <div className="situation__form" onClick={e => e.stopPropagation()}>
                            <label>Why is the answer wrong? <input type="text" aria-label="Why the answer is wrong" value={why} onChange={e => setWhy(e.target.value)} /></label>
                            <button type="button" className="situation__link" disabled={!why.trim()} onClick={reopen}>Reopen this question</button>
                            <button type="button" className="situation__link" onClick={() => setWhy(null)}>Cancel</button>
                        </div>
                    ) : (
                        <button type="button" className="situation__link" onClick={e => { e.stopPropagation(); setWhy('') }}>The answer is wrong — reopen</button>
                    ))}
                    {n.status === 'live' && <WhatIf n={n} />}
                    {msg && <p className="situation__dim">{msg}</p>}
                </td></tr>
            )}
        </>
    )
}

/**
 * THE SCENARIO READ (layers §8.7 2): one answer taken as happened, everything scored again — what moves and the chain in
 * plain words. One button per answer; the read is kept per run, so asking again is free.
 */
function WhatIf({ n }) {
    const [s, setS] = useState(null)
    async function read(option) {
        setS({ status: 'loading', option })
        try { setS({ status: 'ok', option, x: await situationService.scenario(n.node_id, option) }) } catch (e) { setS({ status: 'error', option, error: apiError(e, 'Could not read the scenario') }) }
    }
    const mv = (x) => `${x.name} ${x.toward === 'win' ? `win ${pct(x.before.p_win)} → ${pct(x.after.p_win)}` : `lose ${pct(x.before.p_lose)} → ${pct(x.after.p_lose)}`}`
    return (
        <div className="situation__whatif" onClick={e => e.stopPropagation()}>
            <p><b>What if it happens?</b> {n.options.map(o => <button key={o.key} type="button" className="situation__link" onClick={() => read(o.key)} disabled={s?.status === 'loading'}>{o.label}</button>)}</p>
            {s?.status === 'loading' && <p className="situation__dim">Scoring the network with “{n.options.find(o => o.key === s.option)?.label}” taken as happened…</p>}
            {s?.status === 'error' && <p className="situation__dim">{s.error}</p>}
            {s?.status === 'ok' && (
                <>
                    {s.x.chain ? <p>{s.x.chain}</p> : <p className="situation__dim">{s.x.gap ?? 'No chain written.'}</p>}
                    {s.x.moved.length > 0 && <p className="situation__dim"><b>Moves:</b> {s.x.moved.map(mv).join(' · ')}</p>}
                    {s.x.companies.length > 0 && <p className="situation__dim"><b>Companies:</b> {s.x.companies.map(mv).join(' · ')}</p>}
                    {s.x.watch.length > 0 && <p className="situation__dim"><b>Watch:</b> {s.x.watch.join(' · ')}</p>}
                </>
            )}
        </div>
    )
}
WhatIf.propTypes = { n: PropTypes.object.isRequired }

/** The network's own flags of the week (layers §8.7): what it noticed, each in a line. */
function FlagsList() {
    const [s, setS] = useState({ status: 'loading' })
    useEffect(() => {
        let live = true
        situationService.getFlags().then(x => { if (live) setS({ status: 'ok', x }) }, () => { if (live) setS({ status: 'error' }) })
        return () => { live = false }
    }, [])
    if (s.status !== 'ok' || !(s.x.flags ?? []).length) return null
    const KIND = { move: 'Big move', jump: 'Odds jump', woken: 'Signpost fired', heat: 'Heating up', below: 'From below' }
    return (
        <section className="situation__sec">
            <h3 className="situation__h">The network’s flags · {s.x.as_of}</h3>
            <ul className="situation__items">
                {s.x.flags.map((f, i) => <li key={i}><span className="situation__chip">{KIND[f.kind] ?? f.kind}</span> {f.line ?? f.name ?? f.question}</li>)}
            </ul>
        </section>
    )
}
QuestionRow.propTypes = { n: PropTypes.object.isRequired, run: PropTypes.object.isRequired, open: PropTypes.bool, onToggle: PropTypes.func.isRequired, onChanged: PropTypes.func.isRequired }

function IndustriesTab({ run }) {
    const [win, setWin] = useState('near')
    const { rows, calls, themes, themeCalls, market, marketCalls } = industryTable(inWindow(run.industries, win))
    const [openCode, setOpenCode] = useState(null)
    const entries = run.run.stats?.entries ?? []
    const byId = new Map((run.nodes ?? []).map(n => [n.node_id, n]))
    return (
        <>
            <p className="situation__note">Chances over every path through the network; a split industry gets no call. Calls are at 60% or more, and only when that holds on the questions still open: an answered event moves the numbers but cannot make a call. Size is how big the average push on the industry is (small, medium, large), not a position size. {hasFar(run.industries) ? 'Near holds the effects that start within 6 months, and the forward test is judged on it (3 and 6 months). Far holds those that start 6 to 24 months out.' : 'There is no single horizon: each branch is decided by its question’s resolve-by date (open a row), and the forward test grades the calls at 3 and 6 months.'} Macro alone is the macro layer without the sectors. A forward test, not advice.</p>
            {hasFar(run.industries) && (
                <div className="cal-nav situation__layers" role="tablist" aria-label="Window">
                    {WINDOWS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={win === k} className={`cal-nav__btn${win === k ? ' cal-nav__btn--on' : ''}`} onClick={() => setWin(k)}>{label}</button>)}
                </div>
            )}
            {market.length > 0 && (
                <section className="situation__sec">
                    <h3 className="situation__h">The market</h3>
                    <p className="situation__note">The whole index, not against the industries. The numbers are the chance that the network’s own events push it up or down on net — NOT the chance its price rises or falls: the network holds shocks and their answers, not the market’s usual drift, so it leans to “pushed down”. Called by the same rule, graded against cash (the index’s own return), beside the test.</p>
                    <p><b>Market calls:</b> {marketCalls.length ? marketCalls.map(r => `${r.name} ${r.p_win >= 0.6 ? `pushed up ${pct(r.p_win)}` : `pushed down ${pct(r.p_lose)}`}`).join(' · ') : 'none this run'}</p>
                    <table className="situation__table">
                        <thead><tr><th>Index</th><th title="The chance the network’s events push it up on net">Pushed up</th><th title="The chance the network’s events push it down on net">Pushed down</th><th>Size</th><th>Agreement</th><th>Macro alone</th></tr></thead>
                        <tbody>
                            {market.map(r => (
                                <IndustryRow key={r.code} r={r} byId={byId} open={openCode === r.code} onToggle={() => setOpenCode(c => (c === r.code ? null : r.code))} />
                            ))}
                        </tbody>
                    </table>
                </section>
            )}
            <p><b>Calls:</b> {calls.length ? calls.map(r => `${r.name} ${r.p_win >= 0.6 ? `wins ${pct(r.p_win)}` : `loses ${pct(r.p_lose)}`}`).join(' · ') : 'none this run'}</p>
            {win === 'near' && entries.length > 0 && <p className="situation__dim">Would-be entries this run (the record only, no trades): {entries.map(e => `${e.name} ${e.side} ≥ ${pct(e.level)}`).join('; ')}</p>}
            <table className="situation__table">
                <thead><tr><th>Industry</th><th>Wins</th><th>Loses</th><th title="How big the average push on the industry is, over every path — not a position size">Size</th><th>Agreement</th><th>Macro alone</th></tr></thead>
                <tbody>
                    {rows.map(r => (
                        <IndustryRow key={r.code} r={r} byId={byId} open={openCode === r.code} onToggle={() => setOpenCode(c => (c === r.code ? null : r.code))} />
                    ))}
                </tbody>
            </table>
            {themes.length > 0 && (
                <section className="situation__sec">
                    <h3 className="situation__h">Themes</h3>
                    <p className="situation__note">A theme is a group of listed companies across industries, scored over the same paths and called by the same rule, and graded as its own series against an equal-weight basket of its members. It is not part of the industry test.</p>
                    <p><b>Theme calls:</b> {themeCalls.length ? themeCalls.map(r => `${themeName(r.name)} ${r.p_win >= 0.6 ? `wins ${pct(r.p_win)}` : `loses ${pct(r.p_lose)}`}`).join(' · ') : 'none this run'}</p>
                    <table className="situation__table">
                        <thead><tr><th>Theme</th><th>Wins</th><th>Loses</th><th>Size</th><th>Agreement</th><th>Macro alone</th></tr></thead>
                        <tbody>
                            {themes.map(r => (
                                <IndustryRow key={r.code} r={{ ...r, name: themeName(r.name) }} byId={byId} open={openCode === r.code} onToggle={() => setOpenCode(c => (c === r.code ? null : r.code))} />
                            ))}
                        </tbody>
                    </table>
                </section>
            )}
            <ThemeList />
        </>
    )
}
IndustriesTab.propTypes = { run: PropTypes.object.isRequired }

/** The themes on file: who is in each and the latest evidence (proposed ones wait for the admin's confirm). */
function ThemeList() {
    const [s, setS] = useState({ status: 'loading', themes: [] })
    useEffect(() => {
        let live = true
        situationService.getThemes().then(x => { if (live) setS({ status: 'ok', themes: x.themes ?? [] }) }, () => { if (live) setS({ status: 'error', themes: [] }) })
        return () => { live = false }
    }, [])
    const shown = s.themes.filter(t => t.status !== 'dropped')
    if (!shown.length) return null
    return (
        <section className="situation__sec">
            <h3 className="situation__h">Themes on file</h3>
            <ul className="situation__items">
                {shown.map(t => (
                    <li key={t.code}>
                        <b>{t.name}</b>{t.status === 'proposed' ? <span className="situation__chip">proposed</span> : null} — {t.members.map(m => m.symbol).join(', ')}
                        {t.evidence?.[0] ? <span className="situation__dim"> · latest: {t.evidence[0].date} {t.evidence[0].text}</span> : null}
                    </li>
                ))}
            </ul>
        </section>
    )
}

function IndustryRow({ r, byId, open, onToggle }) {
    return (
        <>
            <tr className="situation__row" onClick={onToggle} aria-expanded={open}>
                <td>{r.name}{(r.early_warning ?? []).length > 0 && <span className="situation__chip situation__chip--warn">early warning</span>}</td>
                <td className="situation__num situation__num--win">{pct(r.p_win)}</td>
                <td className="situation__num situation__num--lose">{pct(r.p_lose)}</td>
                <td className="situation__dim">{r.bucket ?? '—'}</td>
                <td className="situation__num">{pct(r.agreement)}</td>
                <td className="situation__dim">{r.macro ? `${pct(r.macro.p_win)} / ${pct(r.macro.p_lose)}` : '—'}</td>
            </tr>
            {open && (
                <tr className="situation__detail"><td colSpan={6}>
                    <ul className="situation__items">
                        {(r.paths ?? []).map(p => {
                            const by = p.resolve_by ?? byId?.get(p.node_id)?.resolve_by ?? null
                            return <li key={`${p.node_id}|${p.option}`}>“{p.question}”{by ? ` (by ${by})` : ''} → {p.label}: {p.weight >= 0 ? 'helps' : 'hurts'}</li>
                        })}
                    </ul>
                </td></tr>
            )}
        </>
    )
}
IndustryRow.propTypes = { r: PropTypes.object.isRequired, byId: PropTypes.instanceOf(Map), open: PropTypes.bool, onToggle: PropTypes.func.isRequired }

/**
 * THE COMPANY PARTS (layers §8.6): a part per opening — an industry called or flagged, a theme, a single company with a
 * big or surprising event — each with its companies (how exposed, the chance it wins or loses, a call) and its questions.
 */
function CompaniesTab({ run }) {
    const [s, setS] = useState({ status: 'loading', parts: [] })
    const [openKey, setOpenKey] = useState(null)
    useEffect(() => {
        let live = true
        situationService.getCompanies().then(x => { if (live) setS({ status: 'ok', parts: x.parts ?? [] }) }, e => { if (live) setS({ status: 'error', parts: [], error: apiError(e, 'Could not load the company parts') }) })
        return () => { live = false }
    }, [])
    if (s.status === 'loading') return <p className="situation__note">Loading…</p>
    if (s.status === 'error') return <p className="situation__note">{s.error}</p>
    const byId = new Map((run.nodes ?? []).map(n => [n.node_id, n]))
    const calls = s.parts.filter(p => p.status === 'open').flatMap(p => p.companies.filter(c => c.call))
    return (
        <>
            <p className="situation__note">A part opens for an industry the network calls or flags from below, a theme, or one company with a big or surprising event: at most 6, 5 and 5. It picks the companies most exposed, asks what happens to them, and scores each company against its own industry, on those questions and on the network’s branches that set it apart; a call is at 60% or more, held on the open questions. Calls are graded against the company’s own industry, beside the test, never in it. A closed part’s questions run on until answered, without calls. A forward test, not advice.</p>
            {!s.parts.length && <p className="situation__dim">No company part is open yet: they open on the company layer’s Monday run, after the look, the flags and the triage.</p>}
            {s.parts.length > 0 && <p><b>Company calls:</b> {calls.length ? [...new Map(calls.map(c => [c.symbol, c])).values()].map(c => `${c.symbol} ${c.call === 'win' ? `wins ${pct(c.p_win)}` : `loses ${pct(c.p_lose)}`}`).join(' · ') : 'none this week'}</p>}
            {s.parts.map(p => {
                const open = openKey === p.key
                return (
                    <section key={p.key} className="situation__sec">
                        <h3 className="situation__h">
                            <button type="button" className="situation__link" aria-expanded={open} onClick={() => setOpenKey(k => (k === p.key ? null : p.key))}>{partTitle(p)}</button>
                            {p.status === 'closed' && <span className="situation__chip">closed{p.closed_why ? `: ${p.closed_why}` : ''}</span>}
                            <span className="situation__dim"> · opened {p.opened_on}{p.reviewed_on && p.reviewed_on !== p.opened_on ? ` · reviewed ${p.reviewed_on}` : ''} · {p.questions.filter(q => q.status === 'live').length} open questions</span>
                        </h3>
                        <table className="situation__table">
                            <thead><tr><th>Company</th><th>Exposure</th><th>Wins</th><th>Loses</th><th>Call</th></tr></thead>
                            <tbody>
                                {p.companies.map(c => (
                                    <tr key={c.symbol}>
                                        <td><b>{c.symbol}</b>{c.name ? <span className="situation__dim"> {c.name}</span> : null}</td>
                                        <td className="situation__dim">{c.exposure}</td>
                                        <td className="situation__num situation__num--win">{pct(c.p_win)}</td>
                                        <td className="situation__num situation__num--lose">{pct(c.p_lose)}</td>
                                        <td>{c.call === 'win' ? 'wins' : c.call === 'lose' ? 'loses' : '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {open && (
                            <>
                                <p className="situation__dim">{p.why}</p>
                                <ul className="situation__items">
                                    {p.questions.map(q => {
                                        const under = q.given ? byId.get(q.given.node_id) : null
                                        return (
                                            <li key={q.node_id}>
                                                {under && <span className="situation__dim">If “{under.question}” → {under.options.find(o => o.key === q.given.option)?.label ?? q.given.option}: </span>}
                                                <b>{q.question}</b>{q.resolve_by ? <span className="situation__dim"> (by {q.resolve_by})</span> : null}
                                                {q.status === 'resolved' && <span className="situation__chip">answered: {q.options.find(o => o.key === q.resolved?.option)?.label ?? q.resolved?.option}</span>}
                                                <div className="situation__dim">{optionsLine(q)}</div>
                                                {q.options.some(o => o.effects.length) && <div className="situation__dim">{q.options.filter(o => o.effects.length).map(o => `${o.label}: ${effectsLine(o.effects)}`).join(' · ')}</div>}
                                            </li>
                                        )
                                    })}
                                </ul>
                                {(p.network ?? []).length > 0 && (
                                    <>
                                        <p className="situation__dim"><b>From the network</b> — branches that set a company apart from its industry:</p>
                                        <ul className="situation__items">
                                            {p.network.map(b => {
                                                const n = byId.get(b.node_id)
                                                return <li key={`${b.node_id}|${b.option}`}>“{n?.question ?? b.node_id}” → {n?.options.find(o => o.key === b.option)?.label ?? b.option}: <span className="situation__dim">{effectsLine(b.effects)}</span></li>
                                            })}
                                        </ul>
                                    </>
                                )}
                            </>
                        )}
                    </section>
                )
            })}
        </>
    )
}
CompaniesTab.propTypes = { run: PropTypes.object.isRequired }

function UpdatesTab({ run }) {
    const s = run.run.stats ?? {}
    const dropped = run.dropped
    return (
        <>
            <section className="situation__sec">
                <h3 className="situation__h">This run · {run.run.kind}{run.run.trigger ? ` — ${run.run.trigger}` : ''} · {usd(s.cost_usd)}</h3>
                {(s.decisions ?? []).length > 0 ? (
                    <ul className="situation__items">{s.decisions.map((d, i) => <li key={i}><b>{DECISION_LABEL[d.decision] ?? d.decision}</b>{d.applied ? '' : ' (not applied)'}: {d.summary}</li>)}</ul>
                ) : <p className="situation__dim">A build: every question was set fresh.</p>}
                {(s.changes ?? []).length > 0 && <p className="situation__dim">Spread through the links in {s.rounds} rounds; {s.changes.length} numbers moved.</p>}
                {(s.layers ?? []).length > 0 && <p className="situation__dim">Layers run: {s.layers.filter(x => x.ran).map(x => `${LAYER_LABEL(x.layer)} (${x.articles} articles)`).join(' · ') || 'none'}</p>}
                {(s.promoted ?? s.sectors?.promoted ?? []).length > 0 && <p className="situation__dim">Moved up to the macro layer: {(s.promoted ?? s.sectors.promoted).map(p => run.nodes.find(n => n.node_id === p.node_id)?.question ?? p.node_id).join('; ')}</p>}
                {s.outcomes?.ran && <p className="situation__dim">The outcomes review: {outcomesLine(s.outcomes, run.nodes)}</p>}
                {(s.unforeseen ?? []).length > 0 && <p className="situation__dim">⚑ Not foreseen: {s.unforeseen.map(id => run.nodes.find(n => n.node_id === id)?.question ?? id).join('; ')} — what happened was not what its options assumed.</p>}
            </section>
            {dropped && (
                <section className="situation__sec">
                    <h3 className="situation__h">Questions: {dropped.considered} considered · {dropped.open} open · {dropped.settled} settled · {dropped.resolved ?? 0} resolved · {dropped.dropped.length} dropped</h3>
                    {droppedByLayer(dropped.dropped).length > 1 && <p className="situation__dim">Dropped by layer: {droppedByLayer(dropped.dropped).map(([l, n]) => `${LAYER_LABEL(l)} ${n}`).join(' · ')}</p>}
                    <ul className="situation__items">{dropped.dropped.map((d, i) => <li key={i}>{d.flagged ? '⚑ ' : ''}{(d.layer ?? 'macro') !== 'macro' ? `[${LAYER_LABEL(d.layer)}] ` : ''}{d.question} — <span className="situation__dim">{REASON_LABEL[d.reason] ?? d.reason}{d.note ? `: ${d.note}` : ''}</span></li>)}</ul>
                </section>
            )}
            {(run.outside ?? []).length > 0 && (
                <section className="situation__sec">
                    <h3 className="situation__h">Outside the network</h3>
                    <ul className="situation__items">{run.outside.map(o => <li key={o.event_id}>{o.date}: {o.text} — {o.industries.join(', ')}{(o.routed_to ?? []).length ? <span className="situation__dim"> · sent to {o.routed_to.map(LAYER_LABEL).join(', ')}</span> : null}</li>)}</ul>
                </section>
            )}
            <section className="situation__sec">
                <h3 className="situation__h">Runs</h3>
                <ul className="situation__items">{(run.runs ?? []).map(x => <li key={x.run_id}>{x.as_of} · {x.kind}{x.trigger ? ` — ${x.trigger}` : ''} · {usd(x.stats?.cost_usd)}</li>)}</ul>
            </section>
        </>
    )
}
UpdatesTab.propTypes = { run: PropTypes.object.isRequired }

function ScorecardTab() {
    const [s, setS] = useState({ status: 'loading' })
    useEffect(() => {
        let live = true
        situationService.getScorecard().then(x => { if (live) setS({ status: 'ok', x }) }, e => { if (live) setS({ status: 'error', error: apiError(e, 'Could not load the scorecard') }) })
        return () => { live = false }
    }, [])
    if (s.status === 'loading') return <p className="situation__note">Loading…</p>
    if (s.status === 'error') return <p className="situation__note">{s.error}</p>
    const { x } = s
    const a = x.nodes.all
    return (
        <>
            <p className="situation__note">The pass rule was declared before the start and does not change during the test.</p>
            <p><b>{x.started_on ? 'Since' : 'The test has not started'}</b> {x.started_on ?? '(a trial: nothing here counts)'} · {x.verdict.months} months · {x.runs} runs · {x.verdict.pass ? 'PASSED' : 'not passed'}</p>
            <ul className="situation__items">{Object.entries(x.verdict.checks).map(([k, v]) => <li key={k}>{v ? '✓' : '✗'} {k.replace(/^\d_/, '').replace(/_/g, ' ')}</li>)}</ul>
            <p>Questions resolved: {a.questions} · Brier {a.brier?.toFixed(3) ?? '—'} against equal odds {a.equal_odds?.toFixed(3) ?? '—'}</p>
            <p>Industry long − short at 6 months: {x.industries.m6.n} dates, mean {pct(x.industries.m6.mean)}, t {x.industries.m6.t?.toFixed(1) ?? '—'} · the macro layer alone: {pct(x.macro_only?.m6?.mean)} · the plain question: {pct(x.control.m6.mean)}</p>
            {x.cash && <p className="situation__dim">Against cash (did following the calls make money? beside the test): industries at 6 months {x.cash.industries.m6.n} dates, win calls {pct(x.cash.industries.m6.long?.mean)}, lose calls {pct(x.cash.industries.m6.short?.mean)}{(x.cash.themes?.m6?.n ?? 0) > 0 ? ` · themes ${pct(x.cash.themes.m6.long?.mean)} / ${pct(x.cash.themes.m6.short?.mean)}` : ''}{x.companies?.calls?.m6?.cash ? ` · companies ${pct(x.companies.calls.m6.cash.mean)}` : ''}</p>}
            {x.market && <p className="situation__dim">The market (SPY, QQQ, IWM) against cash, not in the verdict: at 3 months {x.market.m3.n} dates, mean {pct(x.market.m3.mean)} · at 6 months {x.market.m6.n} dates, mean {pct(x.market.m6.mean)}, t {x.market.m6.t?.toFixed(1) ?? '—'}</p>}
            {(x.themes?.m6?.n ?? 0) > 0 && <p className="situation__dim">Theme calls at 6 months (their own series, not in the verdict): {x.themes.m6.n} dates · long {pct(x.themes.m6.long?.mean)} · short {pct(x.themes.m6.short?.mean)} against the industries’ average</p>}
            {x.companies?.calls && <p className="situation__dim">Company calls against their own industry (not in the verdict): {x.companies.calls.frozen} made · at 3 months {x.companies.calls.m3.calls} graded over {x.companies.calls.m3.n} weeks, mean {pct(x.companies.calls.m3.mean)} (wins {pct(x.companies.calls.m3.win.mean)}, loses {pct(x.companies.calls.m3.lose.mean)}) · at 6 months {x.companies.calls.m6.calls} graded, mean {pct(x.companies.calls.m6.mean)}, t {x.companies.calls.m6.t?.toFixed(1) ?? '—'}{x.companies.calls.m3.lost + x.companies.calls.m6.lost > 0 ? ` · ${x.companies.calls.m3.lost + x.companies.calls.m6.lost} grades lost (prices gone)` : ''}</p>}
            {x.companies?.triage && <p className="situation__dim">The triage: {x.companies.triage.passed} passed · {x.companies.triage.surprise.parts} opened a part, {x.companies.triage.surprise.hits} of them with a question that moved 15+ points or was answered ({pct(x.companies.triage.surprise.rate)}) · big events for comparison: {x.companies.triage.big.hits} of {x.companies.triage.big.parts} ({pct(x.companies.triage.big.rate)})</p>}
            {x.far && <p className="situation__dim">Far calls (from month 6, not in the verdict): to month 12 {x.far.m12.n} dates, mean {pct(x.far.m12.mean)}, the plain question {pct(x.far.control.m12.mean)} · to month 24 {x.far.m24.n} dates, mean {pct(x.far.m24.mean)}, the plain question {pct(x.far.control.m24.mean)}</p>}
            {x.distance && <p className="situation__dim">By how far out when set: under 6 months {x.distance.under_6m.questions} resolved (Brier {x.distance.under_6m.brier?.toFixed(3) ?? '—'}) · 6–12 months {x.distance['6_to_12m'].questions} (Brier {x.distance['6_to_12m'].brier?.toFixed(3) ?? '—'}) · over 12 months {x.distance.over_12m.questions} (Brier {x.distance.over_12m.brier?.toFixed(3) ?? '—'})</p>}
            {x.unforeseen?.of > 0 && <p className="situation__dim">Not foreseen: {x.unforeseen.questions} of {x.unforeseen.of} resolved questions were won by an outcome their options did not have when forecast</p>}
            {x.kinds && <p className="situation__dim">Starting questions {x.kinds.starts.questions} resolved (Brier {x.kinds.starts.brier?.toFixed(3) ?? '—'}) · follow-ups {x.kinds.follow_ups.questions} resolved (Brier {x.kinds.follow_ups.brier?.toFixed(3) ?? '—'}; graded only when their branch happened)</p>}
            {x.layers && <p className="situation__dim">By layer: macro {x.layers.macro.questions} resolved (Brier {x.layers.macro.brier?.toFixed(3) ?? '—'}) · sectors {x.layers.sectors.questions} resolved (Brier {x.layers.sectors.brier?.toFixed(3) ?? '—'})</p>}
            <p className="situation__dim">Groups: yours {x.nodes.roy.questions} questions (Brier {x.nodes.roy.brier?.toFixed(3) ?? '—'}), the model’s you overrode {x.nodes.overridden.brier?.toFixed(3) ?? '—'}, the model’s you let stand {x.nodes.accepted.brier?.toFixed(3) ?? '—'}.</p>
        </>
    )
}
