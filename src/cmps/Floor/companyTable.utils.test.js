import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tableRow, companiesTable, upsideCell, sortRows } from './companyTable.utils.js'
import { termLines } from './forecastView.utils.js'

// The one company table and the opening lines (Roy, 2026-12-08).

test('termLines: near and long term, win and lose; unscored said', () => {
    assert.deepEqual(termLines({ p_win: 0.53, p_lose: 0.33 }, null), ['Near term: win 53%, lose 33%', 'Long term: not scored'])
})

test('tableRow: the trade in words with its date and odds; the upside a percent, never a price', () => {
    const r = tableRow({ symbol: 'HVT', name: 'Haverty', rating: 'strong_sell', target_date: '2027-03-02', odds: 0.8, upside_pct: -15.4, price: 23.04, target: 19.5, book: 'swing' })
    assert.deepEqual(r.trade, { rating: 'strong_sell', text: 'Strong sell to Mar 2, 2027', odds: 0.8, book: 'swing' })
    assert.equal(upsideCell(r.upside_pct), '−15%')
    assert.equal(upsideCell(18.2), '+18%')
    assert.equal(upsideCell(null), '')
    assert.equal(JSON.stringify(r).includes('23.04'), false)
})

test('companiesTable: each company with its main book row (not a hold), else no trade', () => {
    const rows = companiesTable([{ symbol: 'A', name: 'Alpha' }, { symbol: 'B', name: 'Beta' }],
        [{ symbol: 'A', rating: 'hold', book: 'swing' }, { symbol: 'A', rating: 'buy', odds: 0.6, book: 'long_term', upside_pct: 20 }])
    assert.deepEqual(rows.map(r => [r.symbol, r.trade?.rating ?? null, r.upside_pct]), [['A', 'buy', 20], ['B', null, null]])
})

test('sortRows: by column and direction, nulls last either way; no sort keeps the order', () => {
    const rows = [{ symbol: 'B', upside_pct: 5, trade: { rating: 'buy', odds: 0.5 } }, { symbol: 'A', upside_pct: null, trade: null }, { symbol: 'C', upside_pct: -3, trade: { rating: 'sell', odds: 0.9 } }]
    const syms = (s) => sortRows(rows, s).map(r => r.symbol)
    assert.deepEqual(syms(null), ['B', 'A', 'C'])
    assert.deepEqual(syms({ col: 'upside', dir: -1 }), ['B', 'C', 'A'])
    assert.deepEqual(syms({ col: 'upside', dir: 1 }), ['C', 'B', 'A'])
    assert.deepEqual(syms({ col: 'company', dir: 1 }), ['A', 'B', 'C'])
    assert.deepEqual(syms({ col: 'trade', dir: -1 }), ['B', 'C', 'A'], 'buys first, then sells, no trade last')
})
