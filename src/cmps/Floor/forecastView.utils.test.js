// The Forecast view's arithmetic and words (forecastView.utils.js; forecast-view.md §2, 2026-11-28).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pct, heatClass, callBadge, callText, bySector, marketText, optionsText, pathText, focusView, WINDOWS, indexText, sectorsByNote } from './forecastView.utils.js'

test('pct, the colour class and the call letter', () => {
    assert.deepEqual([pct(0.684), pct(0), pct(null)], ['68%', '0%', '—'])
    assert.deepEqual([heatClass({ heat: 0.9 }), heatClass({ heat: -0.4 }), heatClass({ heat: 0.05 }), heatClass(null)], ['up-4', 'down-2', 'flat', 'none'])
    assert.deepEqual([callBadge({ call: 'win' }), callBadge({ call: 'lose' }), callBadge({ call: null }), callBadge(null)], ['W', 'L', null, null])
    assert.deepEqual(WINDOWS.map(w => w.key), ['near', 'far'])
})

test('callText: a call says its side and odds; no call says both', () => {
    assert.equal(callText({ call: 'win', p_win: 0.68, p_lose: 0.1 }), 'called to win, 68%')
    assert.equal(callText({ call: 'lose', p_win: 0.1, p_lose: 0.82 }), 'called to lose, 82%')
    assert.equal(callText({ call: null, p_win: 0.4, p_lose: 0.3 }), 'no call — win 40%, lose 30%')
    assert.equal(callText(null), 'not scored')
})

test('bySector: sectors by code, their names, tiles hottest first on the window', () => {
    const rows = [
        { code: '40101010', sector: '40', near: { heat: 0.2 }, far: { heat: 0.9 } },
        { code: '40203010', sector: '40', near: { heat: 0.6 }, far: null },
        { code: '10102020', sector: '10', near: { heat: -0.3 }, far: null },
    ]
    const near = bySector(rows, { 10: 'Energy', 40: 'Financials' })
    assert.deepEqual(near.map(s => [s.code, s.name, s.tiles.map(t => t.code)]), [['10', 'Energy', ['10102020']], ['40', 'Financials', ['40203010', '40101010']]])
    assert.deepEqual(bySector(rows, {}, 'far')[1].tiles.map(t => t.code), ['40101010', '40203010'], 'unscored last')
    assert.equal(bySector(rows, {})[0].name, '10', 'a sector with no name: its code')
})

test('bySector: a sector scored as a whole carries its row; one with a row and no industry still shows, by the row\'s name', () => {
    const rows = [{ code: '40101010', sector: '40', near: { heat: 0.2 } }]
    const sr = [{ code: 'S_40', gics: '40', name: 'Financials' }, { code: 'S_55', gics: '55', name: 'Utilities' }]
    const g = bySector(rows, { 40: 'Financials' }, 'near', sr)
    assert.deepEqual(g.map(s => [s.code, s.name, s.row?.code ?? null, s.tiles.length]), [['40', 'Financials', 'S_40', 1], ['55', 'Utilities', 'S_55', 0]])
    assert.equal(bySector(rows, {})[0].row, null, 'no sector rows: none')
})

test('the market, a question, a branch, and a card\'s focus in words', () => {
    assert.equal(marketText({ near: { up: 0.2, down: 0.6 } }), 'pushed up 20% · down 60%')
    assert.equal(marketText({ near: null }), 'not scored')
    assert.equal(optionsText({ options: [{ label: 'Hikes', p: 0.4 }, { label: 'Holds', p: 0.6 }] }), 'Hikes 40% · Holds 60%')
    assert.equal(pathText({ question: 'Fed hikes?', label: 'Hikes', helps: false }), 'Fed hikes? → Hikes (hurts)')
    assert.deepEqual(focusView({ symbol: ' nvda ' }), { level: 'company', symbol: 'NVDA' })
    assert.deepEqual(focusView({ code: '45301020' }), { level: 'industry', code: '45301020' })
    assert.equal(focusView(null), null)
})

test('oddsText: a call as one side, else both; the title says whose odds and the window; null without scores', async () => {
    const { oddsText } = await import('./forecastView.utils.js')
    const near = oddsText({ window: 'near', on: 'company', name: 'GEV', call: 'win', p_win: 0.75, p_lose: 0.17 })
    assert.deepEqual([near.text, near.cls], ['win 75%', 'fv-odds fv-odds--win'])
    assert.match(near.title, /on the company itself, the next 6 months[\s\S]*a call \(60% or more, 40 points ahead of the other side\)/)
    assert.equal(oddsText({ window: 'far', on: 'industry', name: 'Banks', call: 'lose', p_win: 0.1, p_lose: 0.64 }).text, 'lose 64%')
    const none = oddsText({ window: 'far', on: 'industry', name: 'Banks', call: null, p_win: 0.3, p_lose: 0.2 })
    assert.deepEqual([none.text, none.cls], ['win 30% · lose 20%', 'fv-odds fv-odds--none'])
    assert.match(none.title, /on its industry, Banks, 6–24 months/)
    assert.equal(oddsText(null), null)
})

test('leadText: a call as before; with no call, its odds all the same and whose they are; nothing at all → "no call"', async () => {
    const { leadText } = await import('./forecastView.utils.js')
    assert.equal(leadText({ on: 'company', name: 'GEV', call: 'win', p: 0.75 }), 'called to win, 75% — on the company itself')
    assert.equal(leadText(null, { on: 'company', name: 'QUBT', call: null, p_win: 0, p_lose: 0.4 }), 'no call — win 0% · lose 40%, on the company itself')
    assert.equal(leadText(null, { on: 'industry', name: 'Systems Software', call: null, p_win: 0.43, p_lose: 0.33 }), 'no call — win 43% · lose 33%, on its industry Systems Software')
    assert.equal(leadText(null, null), 'no call')
})

test('indexText: up and down (of the market, or a window view), then a large fall or rise when there is one', () => {
    assert.equal(indexText({ up: 0.01, down: 0.99 }, { up: 0, down: 0.69 }), 'up 1% · down 99% · large fall 69%')
    assert.equal(indexText({ p_win: 0.3, p_lose: 0.2 }, { up: 0.1, down: 0.05 }), 'up 30% · down 20% · large fall 5% · large rise 10%')
    assert.equal(indexText({ up: 0.2, down: 0.1 }, null), 'up 20% · down 10%')
    assert.equal(indexText(null, null), 'not scored')
})

test('sectorsByNote: a flagged sector first, then the largest chance of a large move', () => {
    const rows = [{ code: 'a', tail: { near: { up: 0.1, down: 0 } } }, { code: 'b', tail: { far: { up: 0, down: 0.5 } } }, { code: 'c', flags: [{ kind: 'crisis' }], tail: {} }]
    assert.deepEqual(sectorsByNote(rows).map(r => r.code), ['c', 'b', 'a'])
})

test("pathMeta: a story's path in one line — its chance, size, timing and date; what is missing left out", async () => {
    const { pathMeta } = await import('./forecastView.utils.js')
    assert.equal(pathMeta({ p: 0.553, size: 'large', window: 'far', decided_by: '2027-06-30' }), '55% likely · a large move · 6–24 months out · decided by 2027-06-30')
    assert.equal(pathMeta({ p: 0.3, size: 'small', window: 'near' }), '30% likely · a small move · within 6 months')
    assert.equal(pathMeta({}), '— likely')
})

test('groupFlags: by kind in the fixed order, empty groups out, an unknown kind last; building real first, noise last; nothing dropped', async () => {
    const { groupFlags, flagTag } = await import('./forecastView.utils.js')
    const f = [{ kind: 'move', n: 1 }, { kind: 'building', direction: 'down', real: 'real', n: 2 }, { kind: 'new_kind' }, { kind: 'building', direction: 'up', real: 'noise', n: 3 },
        { kind: 'crisis' }, { kind: 'building', direction: 'up', real: 'real', n: 4 }, { kind: 'move', n: 5 }]
    const g = groupFlags(f)
    assert.deepEqual(g.map(x => [x.key, x.head, x.flags.length]), [['crisis', 'Crisis possible', 1], ['building-up', 'Building up', 2], ['building-down', 'Building down', 1], ['move', 'Moving', 2], ['new_kind', 'new_kind', 1]])
    assert.deepEqual(g[1].flags.map(x => x.n), [4, 3])
    assert.deepEqual(g[3].flags.map(x => x.n), [1, 5])
    assert.equal(g.reduce((n, x) => n + x.flags.length, 0), f.length)
    assert.deepEqual(groupFlags(), [])
    assert.equal(flagTag({ kind: 'building', target: 'industry', real: 'real' }), 'industry')
    assert.equal(flagTag({ kind: 'building', target: 'trade', real: 'noise' }), 'trade · maybe noise')
    assert.equal(flagTag({ kind: 'crisis', window: 'far' }), '6–24 months')
    assert.equal(flagTag({ kind: 'move' }), '')
})
