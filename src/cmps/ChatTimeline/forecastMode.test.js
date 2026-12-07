import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MODE_OPTIONS, modeOf, modeOption, modeOptionsFor } from './mode.utils.js'
import { CONFIRM, ROLE, confirmAction, confirmLabel, canChange, barBuild } from './buildSummary.utils.js'
import { buildWords, BUILDERS } from '../SidePane/buildStatus.js'

// THE FORECAST MODE (backend docs/design/forecast-questions.md, Roy 2026-11-29): a fifth mode on the picker, a builder whose
// build is code over the user's own question — Confirm puts it into the forecast; no Change, no stale recheck.

test('the picker offers Forecast, last; a forecast floor is its mode', () => {
    assert.deepEqual(MODE_OPTIONS.map(o => o.mode), ['general', 'mentor', 'portfolio', 'forecast'])
    assert.equal(modeOption('forecast').short, 'Forecast')
    assert.equal(modeOf('forecast'), 'forecast')
})

test('the Forecast mode is the admin\'s alone (axl-analysis-offer.md §2 4, 2026-12-07): a trader picks General, Trader, Portfolio', () => {
    assert.deepEqual(modeOptionsFor(false).map(o => o.mode), ['general', 'mentor', 'portfolio'])
    assert.deepEqual(modeOptionsFor(true).map(o => o.mode), ['general', 'mentor', 'portfolio', 'forecast'])
})

test("the forecast build: Confirm generates it into the forecast; never Change; the bar finds it; its words", () => {
    assert.equal(CONFIRM.forecast, 'generate')
    assert.equal(confirmAction('forecast', { draft: {} }), 'generate')
    assert.equal(confirmLabel('forecast'), 'Confirm — into the forecast')
    assert.equal(confirmLabel('mentor'), 'Confirm — save and arm')
    assert.equal(canChange('forecast'), false)
    assert.equal(canChange('mentor'), true)
    assert.equal(ROLE.forecast, 'forecast')
    assert.ok(BUILDERS.includes('forecast'))
    assert.equal(barBuild({ forecast: { build: { status: 'ready', title: '"Q"' } } }).agent, 'forecast')
    assert.equal(buildWords('forecast', { status: 'declined', title: '"Q"', reason: 'it asks whether an industry beats the market.' }), '"Q" was not built: it asks whether an industry beats the market.')
    assert.match(buildWords('forecast', { status: 'ready', title: '"Q"' }), /Review it — Confirm puts a built question into the forecast/)
    assert.match(buildWords('forecast', { status: 'building', title: '"Q"' }), /^Checking "Q" against the forecast — and building it when the house does not track it/)
})
