import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openCompanyRequest } from './openCompany.js'

test('an old coverage card opens its company in the Forecast view', () => {
    assert.deepEqual(openCompanyRequest('nvda'), { key: 'forecasts', symbol: 'NVDA' })
})

test('a card with no stock opens the Forecast view itself', () => {
    for (const s of [undefined, null, '', '  ']) assert.deepEqual(openCompanyRequest(s), { key: 'forecasts' })
})

test('a fresh object each press', () => {
    assert.notEqual(openCompanyRequest('A'), openCompanyRequest('A'))
})
