import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutOdds, endLabels, nearestDay, valuesOn, chartDays, dayLabel, pctText } from './oddsChart.utils.js'

const SIZE = { width: 640, height: 220, pad: { l: 40, r: 120, t: 10, b: 30 } }
const PATH = {
    near: [{ on: '2026-11-30', p_win: 0.5, p_lose: 0.3 }, { on: '2026-12-07', p_win: 0.6, p_lose: 0.2 }],
    far: [{ on: '2026-12-05', p_win: 0.3, p_lose: 0.1 }],
}

test('the days across both windows, oldest first; labels', () => {
    assert.deepEqual(chartDays(PATH), ['2026-11-30', '2026-12-05', '2026-12-07'])
    assert.equal(dayLabel('2026-12-07'), 'Dec 7')
    assert.equal(pctText(0.604), '60%')
    assert.equal(pctText(null), '—')
})

test('layout: x by day across the plot, y 0–100% top to bottom, each series its own line', () => {
    const L = layoutOdds(PATH, SIZE)
    assert.equal(L.x('2026-11-30'), 40)
    assert.equal(L.x('2026-12-07'), 520)
    assert.equal(L.y(1), 10)
    assert.equal(L.y(0), 190)
    assert.deepEqual(L.lines.map(l => l.key), ['near_win', 'near_lose', 'far_win', 'far_lose'])
    assert.deepEqual(L.lines[0].points.map(p => p.p), [0.5, 0.6])
    assert.equal(L.xTicks.at(-1).text, 'Dec 7')
    assert.equal(layoutOdds({ near: [], far: [] }, SIZE), null)
    assert.equal(layoutOdds(null, SIZE), null)
})

test('one day alone sits in the middle', () => {
    const L = layoutOdds({ near: [{ on: '2026-12-07', p_win: 0.4, p_lose: 0.2 }], far: [] }, SIZE)
    assert.equal(L.x('2026-12-07'), 280)
    assert.equal(L.lines.length, 2)
})

test('end labels never overlap and stay inside the plot', () => {
    const lines = [0.5, 0.505, 0.51, 0.0].map((p, i) => ({ key: `k${i}`, cls: 'near', label: `S${i} · win`, points: [{ p, y: 190 - p * 180 }] }))
    const e = endLabels(lines, { top: 10, bottom: 190 })
    const ys = e.map(x => x.y).sort((a, b) => a - b)
    for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] >= 13)
    assert.ok(ys.at(-1) <= 190 && ys[0] >= 10)
    assert.match(e.find(x => x.key === 'k3').text, /S3 win 0%/)
})

test('hover: the nearest day and each series on it', () => {
    const L = layoutOdds(PATH, SIZE)
    assert.equal(nearestDay(L.days, 500, L.x), '2026-12-07')
    assert.deepEqual(valuesOn(L.lines, '2026-12-05').map(v => [v.key, v.p]), [['far_win', 0.3], ['far_lose', 0.1]])
})
