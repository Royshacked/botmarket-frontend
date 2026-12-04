// The house's trade in plain words (houseTrade.utils.js). Node's built-in harness.
import test from 'node:test'
import assert from 'node:assert/strict'
import { dayText, moneyText, chanceText, horizonLine, headVerdict, scenarioLine } from './houseTrade.utils.js'
import { bookOrigin, bookHandoff } from './book.utils.js'

test('dates, prices and chances the way a person says them', () => {
    assert.equal(dayText('2027-03-01'), 'Mar 1, 2027')
    assert.equal(moneyText(1126.91), '$1,127')
    assert.equal(moneyText(35.14), '$35')
    assert.equal(moneyText(4.237), '$4.24')
    assert.equal(moneyText(null), null)
    assert.deepEqual([0.75, 0.55, 0.35, 0.2, 0.1].map(chanceText), ['very likely (about 75%)', 'likely (about 55%)', 'a real chance (about 35%)', 'possible (about 20%)', 'unlikely (about 10%)'])
})

test('a horizon in one sentence: what we would do, until when, the price and the move; a quiet one says nothing decides it', () => {
    assert.equal(horizonLine({ ends_on: '2027-03-01', verdict: 'buy', pt: 130, implied_pct: 18.2 }), 'Until Mar 1, 2027 — we would buy. We see the price at about $130 (up 18% from today).')
    assert.equal(horizonLine({ ends_on: '2027-10-15', verdict: 'sell', pt: 80, implied_pct: -7.7 }), 'Until Oct 15, 2027 — we would sell (bet on a fall). We see the price at about $80 (down 8% from today).')
    assert.equal(horizonLine({ ends_on: '2027-10-15', verdict: 'hold', pt: null }), 'Until Oct 15, 2027 — we would stay out for now. Nothing should decide it before then.')
    assert.equal(horizonLine({ ends_on: '2027-02-18', verdict: 'hold', pt: 658, implied_pct: 0.2 }), 'Until Feb 18, 2027 — we would stay out for now. We see the price at about $658 (about today’s price).')
    assert.deepEqual(headVerdict({ horizons: [{ ends_on: 'a', verdict: 'hold' }, { ends_on: 'b', verdict: 'buy' }] }), { verdict: 'buy', ends_on: 'b' })
    assert.equal(headVerdict({ horizons: [] }), null)
})

test("a book row of the house's analyst: its origin, and a SELL hands Mentor a short", () => {
    const row = { symbol: 'HCI', rating: 'sell', target: 172, origin: { source: 'prometheus', why: 'catastrophe risk' } }
    assert.deepEqual(bookOrigin(row), { text: 'Forecast', title: 'The house’s analyst: catastrophe risk' })
    assert.equal(bookHandoff(row, 'long_term').direction, 'short')
    assert.equal(bookHandoff({ ...row, rating: 'buy' }, 'long_term').direction, 'long')
    assert.equal(bookHandoff({ ...row, origin: { source: 'desk' } }, 'long_term').direction, 'long', 'the old coverage as before')
})

test('a way it could go: the chance in words, the price only when his picture names none (the PWR drive, 2026-12-04)', () => {
    assert.equal(scenarioLine({ label: 'If backlog falls short, shares could fall to about $550.', p: 0.25, price: 546 }), 'If backlog falls short, shares could fall to about $550 — possible (about 25%)')
    assert.equal(scenarioLine({ label: 'If lending stays strong, shares could rise', p: 0.6, price: 280 }), 'If lending stays strong, shares could rise — likely (about 60%), about $280')
})
