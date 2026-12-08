import { test } from 'node:test'
import assert from 'node:assert/strict'
import { heatRow, moveText, shortDay } from './forecastView.utils.js'

// Heating up · Cooling down rows (backend heating-cooling.md §5).

test('moveText: then → now since a short day; now alone; nothing', () => {
    assert.equal(moveText({ then: 0.62, now: 0.74, since: '2026-12-01' }), '62% → 74% since Dec 1')
    assert.equal(moveText({ then: null, now: 0.55 }), 'now 55%')
    assert.equal(moveText(null), '')
    assert.equal(shortDay('nope'), '')
})

test('heatRow: a company trade, a setup, both; a group on its side and window', () => {
    const co = { kind: 'company', verdict: 'buy', ends_on: '2027-09-30', price: 310.22, pt: 385.26, move: { then: 0.75, now: 0.4, since: '2026-12-05', setup: { then: 0.23, now: 0.31, since: '2026-12-05' } } }
    assert.deepEqual(heatRow({ ...co, what: 'trade' }), { base: 'BUY to Sep 30 · $310 → $385', odds: 'odds 75% → 40% since Dec 5', setup: null })
    assert.deepEqual(heatRow({ ...co, what: 'setup' }), { base: 'BUY to Sep 30 · $310 → $385', odds: 'setup 23% → 31% since Dec 5', setup: null })
    assert.equal(heatRow({ ...co, what: 'both' }).setup, 'setup 23% → 31% since Dec 5')
    assert.deepEqual(heatRow({ kind: 'theme', side: 'lose', window: 'near', move: { then: 0.36, now: 0.52, since: '2026-11-30' } }), { base: 'To lose · next 6 months', odds: 'odds 36% → 52% since Nov 30', setup: null })
})
