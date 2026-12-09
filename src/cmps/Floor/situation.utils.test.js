import { test } from 'node:test'
import assert from 'node:assert/strict'

import { pct, safe, drawn, treesOf, boxLabel, treeDiagram, crossDiagram, industryTable, inWindow, hasFar, historyLines, layersOf, nodesForLayer, droppedByLayer, treeKey, TREE_LABEL, LAYER_LABEL, outcomesLine, REASON_LABEL, endsOf, storyRole, treeTitle, isCall, partTitle, optionsLine, effectsLine } from './situation.utils.js'

test('industryTable: the market apart from the industries and the themes, its calls by the same rule', () => {
    const t = industryTable([{ level: 'sub_industry', code: 'A', name: 'A', p_win: 0.7, p_lose: 0 }, { level: 'market', code: 'M_SPY', name: 'S&P 500 (SPY)', p_win: 0.1, p_lose: 0.65 }, { level: 'market', code: 'M_QQQ', name: 'Nasdaq-100 (QQQ)', p_win: 0.2, p_lose: 0.3 }])
    assert.deepEqual(t.rows.map(r => r.code), ['A'])
    assert.deepEqual(t.market.map(r => r.code), ['M_SPY', 'M_QQQ'], 'in its own order')
    assert.deepEqual(t.marketCalls.map(r => r.code), ['M_SPY'])
})

test('company parts: a title by what opened it; options with where they started when moved; effects in a few words', () => {
    assert.equal(partTitle({ kind: 'co', symbol: 'CRWD', source: 'big', companies: [{ symbol: 'CRWD', name: 'CrowdStrike' }] }), 'CRWD CrowdStrike · a big event')
    assert.equal(partTitle({ kind: 'theme', name: 'Grid equipment (theme)', source: 'theme' }), 'Grid equipment · a live theme')
    assert.equal(partTitle({ kind: 'ind', name: 'Mortgage REITs', source: 'below' }), 'Mortgage REITs · flagged from below')
    assert.equal(optionsLine({ options: [{ label: 'Yes', p: 0.3, first: 0.5 }, { label: 'No', p: 0.7, first: 0.7 }] }), 'Yes 30% (was 50%) · No 70%')
    assert.equal(effectsLine([{ symbol: 'AGNC', direction: 'down', bucket: 'large' }, { symbol: 'NLY', direction: 'down', bucket: 'small' }]), 'AGNC down large, NLY down small')
})

const node = (node_id, tree, opts, over = {}) => ({ node_id, tree, question: `Q ${node_id}?`, status: 'live', kind: 'open', woken: [],
    options: Object.entries(opts).map(([key, p]) => ({ key, label: key, p })), ...over })

test('pct and safe', () => {
    assert.equal(pct(0.254), '25%')
    assert.equal(pct(null), '—')
    assert.equal(safe('a "quoted" [x] | y'), 'a quoted x y')
    assert.equal(safe('x'.repeat(100), 10).length, 10)
})

test('drawn and treesOf keep live and resolved, grouped by tree in order', () => {
    const ns = [node('a', 't1', { y: 1 }), node('b', 't2', { y: 1 }, { status: 'dropped' }), node('c', 't1', { y: 1 }, { status: 'resolved' }), node('d', 't3', { y: 1 })]
    assert.deepEqual(drawn(ns).map(n => n.node_id), ['a', 'c', 'd'])
    assert.deepEqual(treesOf(ns).map(([t, xs]) => [t, xs.length]), [['t1', 2], ['t3', 1]])
})

test('boxLabel marks dormant, woken and resolved options', () => {
    const n = node('q', 't', { yes: 0.85, no: 0.15 }, { kind: 'settled', options: [{ key: 'yes', label: 'Yes', p: 0.85 }, { key: 'no', label: 'No', p: 0.15, dormant: true }] })
    assert.equal(boxLabel(n), 'Q q?<br/>Yes 85%<br/>No 15% · dormant')
    assert.match(boxLabel({ ...n, woken: [{ option: 'no' }] }), /No 15% ⚠ woken/)
    assert.match(boxLabel({ ...n, status: 'resolved', resolved: { option: 'yes' } }), /Yes 85% ✓/)
})

test('treeDiagram: boxes, the branch a child hangs under, and links inside the tree', () => {
    const parent = node('p', 't', { yes: 0.85, no: 0.15 })
    const child = node('c', 't', { a: 0.5, b: 0.5 }, { given: { node_id: 'p', option: 'yes' } })
    const d = treeDiagram([parent, child], [{ from: { node_id: 'c', option: 'a' }, to: { node_id: 'p', option: 'no' }, shift: -0.4 }])
    assert.match(d, /^flowchart LR/)
    assert.match(d, /n0\["Q p\?<br\/>yes 85%<br\/>no 15%"\]:::open/)
    assert.match(d, /n0 -->\|"yes"\| n1/)
    assert.match(d, /n1 -\.->\|"a lowers no"\| n0/)
})

test('crossDiagram: only links that cross trees, in tree boxes; none → null', () => {
    const a = node('a', 'tariffs_trade', { all: 0.25, none: 0.75 }), b = node('b', 'inflation_fed_rates', { rises: 0.2, falls: 0.8 }), c = node('c', 'tariffs_trade', { x: 1 })
    const d = crossDiagram([a, b, c], [{ from: { node_id: 'a', option: 'all' }, to: { node_id: 'b', option: 'rises' }, shift: 0.8 }, { from: { node_id: 'a', option: 'all' }, to: { node_id: 'c', option: 'x' }, shift: 0.3 }])
    assert.match(d, /subgraph s0\["Tariffs trade"\]/)
    assert.match(d, /c0 -\.->\|"all raises rises"\| c1/)
    assert.match(d, /style s0 fill:transparent/)
    assert.ok(!d.includes('Q c?'), 'a link inside one tree is not drawn here')
    assert.equal(crossDiagram([a, b], []), null)
})

test('inWindow: near and far are separate tables; an industry no path moves in a window is not in it; an old run is as it was', () => {
    const P = [{ node_id: 'n' }]
    const rows = [{ code: 'A', p_win: 0.7, p_lose: 0, paths: P, far: { p_win: 0, p_lose: 0, paths: [] } }, { code: 'B', p_win: 0, p_lose: 0, paths: [], far: { p_win: 0.1, p_lose: 0.8, paths: P } }]
    assert.deepEqual(inWindow(rows, 'near').map(r => r.code), ['A'])
    assert.deepEqual(inWindow(rows, 'far').map(r => [r.code, r.p_lose]), [['B', 0.8]])
    const old = [{ code: 'A', p_win: 0.7, p_lose: 0 }]
    assert.equal(hasFar(old), false)
    assert.deepEqual(inWindow(old, 'near'), old)
})

test('industryTable: the most one-sided first; calls at 60%+', () => {
    const t = industryTable([{ name: 'A', p_win: 0.3, p_lose: 0.2 }, { name: 'B', p_win: 0.1, p_lose: 0.7 }, { name: 'C', p_win: 0.62, p_lose: 0 }])
    assert.deepEqual(t.rows.map(r => r.name), ['B', 'C', 'A'])
    assert.deepEqual(t.calls.map(r => r.name), ['B', 'C'])
})

test('historyLines: one line per run', () => {
    assert.deepEqual(historyLines([{ run_id: 'r1', as_of: '2025-01-07', kind: 'build', set_by: 'llm', options: [{ label: 'Yes', p: 0.85 }, { label: 'No', p: 0.15 }] }]),
        [{ key: 'r1', when: '2025-01-07', kind: 'build', by: 'llm', text: 'Yes 85% / No 15%' }])
})

test('the layers: present layers macro first; a layer with the nodes linked to it; dropped counted per layer; sector trees keyed apart', () => {
    const m = node('m', 'energy', { a: 0.5 }), h = node('h', 'drug_pricing', { a: 0.5 }, { layer: '35' }), t = node('t', 'chips', { a: 0.5 }, { layer: '45' })
    assert.deepEqual(layersOf([t, h, m]), [['macro', 1], ['35', 1], ['45', 1]])
    const links = [{ from: { node_id: 'm', option: 'a' }, to: { node_id: 'h', option: 'a' }, shift: 1 }]
    assert.deepEqual(nodesForLayer([m, h, t], links, '35').map(n => n.node_id), ['m', 'h'])
    assert.equal(nodesForLayer([m, h, t], links, 'all').length, 3)
    assert.deepEqual(droppedByLayer([{ layer: '35' }, {}, { layer: '35' }]), [['35', 2], ['macro', 1]])
    assert.equal(treeKey(h), '35:drug_pricing')
    assert.equal(TREE_LABEL(treeKey(h)), 'Health Care · Drug pricing')
    assert.equal(TREE_LABEL('energy'), 'Energy')
    assert.equal(LAYER_LABEL('macro'), 'Macro')
    assert.deepEqual(treesOf([m, node('m2', 'drug_pricing', { a: 1 }), h]).map(([k]) => k), ['energy', 'drug_pricing', '35:drug_pricing'])
})

test('outcomesLine: added, reworded and follow-ups (named by the option they hang under); a follow-up dropped says why', () => {
    const ceo = { node_id: 'ceo', question: 'Does Nvidia name a permanent CEO?', options: [{ key: 'yes', label: 'Yes' }, { key: 'no', label: 'No' }] }
    const line = outcomesLine({ added: [{ node_id: 'ceo', label: 'Huang returns' }], reworded: [], followUps: [{ node_id: 'who', parent: 'ceo', option: 'yes', question: 'Who becomes CEO?' }] }, [ceo])
    assert.equal(line, 'added "Huang returns" to Does Nvidia name a permanent CEO?; follow-up Who becomes CEO?, if "Yes"')
    assert.equal(outcomesLine({ added: [], reworded: [] }), "every question's options stood")
    assert.equal(REASON_LABEL.parent_resolved, 'its parent resolved another way')
})

// ── trees step 7: "ends here" shown, the story's role named ──
test('a live branch that ends says so in its box; the reasons are listed for the tree; a resolved node lists none', () => {
    const n = node('a', 't', { yes: 0.6, no: 0.4 })
    n.options[1].ends = 'nothing further would change which industries win'
    assert.match(boxLabel(n), /no 40% · ends here/)
    assert.doesNotMatch(boxLabel(n), /yes 60% · ends here/)
    assert.deepEqual(endsOf([n]), [{ node_id: 'a', question: 'Q a?', label: 'no', reason: 'nothing further would change which industries win' }])
    assert.deepEqual(endsOf([{ ...n, status: 'resolved' }]), [])
    assert.doesNotMatch(boxLabel({ ...n, status: 'resolved', resolved: { option: 'yes' } }), /ends here/)
})

test('storyRole: a trend, a trend\'s cause or rival by its start; a plain story none', () => {
    const start = (over) => [node('s', 'x', { a: 0.5, b: 0.5 }, over), node('f', 'x', { a: 0.5, b: 0.5 }, { given: { node_id: 's', option: 'a' }, role: null })]
    assert.equal(storyRole(start({ role: 'trend' })), 'Trend')
    assert.equal(storyRole(start({ role: 'cause', role_of: 'ai_capex' })), 'Why AI capex keeps going')
    assert.equal(storyRole(start({ role: 'rival', role_of: 'ai_capex' })), 'What could break AI capex')
    assert.equal(storyRole(start({ role: 'decision' })), null)
    assert.equal(storyRole(start({})), null)
    assert.equal(REASON_LABEL.starts_full, 'the starting places were full')
})

test('tree names: capitals put back on short names (PCE, AI, OPEC…), the Fed and proper names kept; plain words left alone', () => {
    assert.equal(TREE_LABEL('core_pce'), 'Core PCE')
    assert.equal(TREE_LABEL('ai_capex_rival'), 'AI capex rival')
    assert.equal(TREE_LABEL('opec_jan_output'), 'OPEC jan output')
    assert.equal(TREE_LABEL('fed_december_decision'), 'Fed december decision')
    assert.equal(TREE_LABEL('us_china_truce_expiry'), 'US China truce expiry')
    assert.equal(TREE_LABEL('45:nvidia_demand'), 'Information Technology · Nvidia demand')
    assert.equal(TREE_LABEL('mortgage_rates_up'), 'Mortgage rates up')
})

test('treeTitle: a cause or rival is titled by what it is, after its sector, never its tree name too; a trend is noted', () => {
    const start = (tree, over) => [node('s', tree, { a: 0.5, b: 0.5 }, over)]
    assert.deepEqual(treeTitle('45:nvidia_demand_rival', start('nvidia_demand_rival', { role: 'rival', role_of: 'nvidia_demand' })), { title: 'Information Technology · What could break Nvidia demand', note: null })
    assert.deepEqual(treeTitle('core_pce_cause', start('core_pce_cause', { role: 'cause', role_of: 'core_pce' })), { title: 'Why Core PCE keeps going', note: null })
    assert.deepEqual(treeTitle('core_pce', start('core_pce', { role: 'trend' })), { title: 'Core PCE', note: 'Trend' })
    assert.deepEqual(treeTitle('fed', start('fed', {})), { title: 'Fed', note: null })
})

test('industryTable: an industry moved only by answered questions (open: false) is shown but is no call; an old row counts', () => {
    const t = industryTable([{ name: 'IT', p_win: 1, p_lose: 0, open: false }, { name: 'Home', p_win: 0, p_lose: 0.9, open: true }, { name: 'Old', p_win: 0.7, p_lose: 0 }])
    assert.deepEqual(t.rows.map(r => r.name), ['IT', 'Home', 'Old'])
    assert.deepEqual(t.calls.map(r => r.name), ['Home', 'Old'])
})

test('isCall: the side must hold on the open questions alone; no open question, no call; an old row as it is', () => {
    assert.equal(isCall({ p_win: 1, p_lose: 0, open: true, held: { p_win: 0.25, p_lose: 0 } }), false)
    assert.equal(isCall({ p_win: 0, p_lose: 0.85, open: true, held: { p_win: 0, p_lose: 0.8 } }), true)
    assert.equal(isCall({ p_win: 1, p_lose: 0, open: false }), false)
    assert.equal(isCall({ p_win: 0.7, p_lose: 0 }), true)
})

test('isCall: 60% AND 40 points ahead of the other side, as the backend (Roy, 2026-12-09)', () => {
    assert.equal(isCall({ p_win: 0.65, p_lose: 0.35 }), false)
    assert.equal(isCall({ p_win: 0.7, p_lose: 0.3 }), true)
    assert.equal(isCall({ p_win: 0.3, p_lose: 0.7 }), true)
    assert.equal(isCall({ p_win: 0.62, p_lose: 0.25 }), false, 'a flat share: 60% met, the lead not')
    assert.equal(isCall({ p_win: 0.8, p_lose: 0.2, held: { p_win: 0.65, p_lose: 0.35 } }), false, 'the lead must hold on the open questions too')
    assert.deepEqual(industryTable([{ name: 'Mach', p_win: 1, p_lose: 0, open: true, held: { p_win: 0.25, p_lose: 0 } }]).calls, [])
})
