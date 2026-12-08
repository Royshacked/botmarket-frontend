import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutNet, netPoints, nearestPoint, dayLabel, pctText, netText } from './oddsChart.utils.js'

const SIZE = { width: 300, height: 150, pad: { l: 40, r: 10, t: 10, b: 20 } }
const NEAR = [{ on: '2026-12-07', p_win: 0.6, p_lose: 0.2 }, { on: '2026-11-30', p_win: 0.2, p_lose: 0.5 }, { on: '2026-12-03', p_win: 0.5, p_lose: null }]

test('labels', () => {
    assert.equal(dayLabel('2026-12-07'), 'Dec 7')
    assert.equal(pctText(0.604), '60%')
    assert.equal(netText(0.4), '+40%')
    assert.equal(netText(-0.12), '−12%')
    assert.equal(netText(0.001), '0%')
})

test('the line is win minus lose, oldest first; a point without both odds is left out', () => {
    assert.deepEqual(netPoints(NEAR).map(p => [p.on, Math.round(p.net * 100)]), [['2026-11-30', -30], ['2026-12-07', 40]])
    assert.deepEqual(netPoints(null), [])
})

test('layout: days across, a scale symmetric around zero (at least ±50%), zero in the middle', () => {
    const L = layoutNet(NEAR, SIZE)
    assert.equal(L.x('2026-11-30'), 40)
    assert.equal(L.x('2026-12-07'), 290)
    assert.equal(L.zeroY, 70)
    assert.deepEqual(L.yTicks.map(t => t.text), ['+50%', '0%', '−50%'])
    assert.ok(L.points[0].y > L.zeroY, 'leaning to lose sits below zero')
    assert.ok(L.points[1].y < L.zeroY, 'leaning to win sits above')
    // A swing past 50% widens the scale to the next 25%.
    assert.deepEqual(layoutNet([{ on: '2026-12-01', p_win: 0.8, p_lose: 0.1 }], SIZE).yTicks.map(t => t.text), ['+75%', '0%', '−75%'])
    assert.equal(layoutNet([], SIZE), null)
})

test('one day alone sits in the middle; at most three day labels', () => {
    assert.equal(layoutNet([{ on: '2026-12-07', p_win: 0.4, p_lose: 0.2 }], SIZE).points[0].x, 165)
    const many = Array.from({ length: 9 }, (_, i) => ({ on: `2026-12-0${i + 1}`, p_win: 0.5, p_lose: 0.3 }))
    assert.deepEqual(layoutNet(many, SIZE).xTicks.map(t => t.text), ['Dec 1', 'Dec 5', 'Dec 9'])
})

test('hover: the nearest point', () => {
    const L = layoutNet(NEAR, SIZE)
    assert.equal(nearestPoint(L.points, 280).on, '2026-12-07')
    assert.equal(nearestPoint([], 10), null)
})
