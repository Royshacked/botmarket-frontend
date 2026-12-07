// The house's book in the Forecast view (book.utils.js) — Swing, Long term and Covered companies. Node's built-in harness.
import test from 'node:test'
import assert from 'node:assert/strict'
import { bookResult, bookOrigin, bookTiming, isBuy, coveredRows, pageRow, bookHandoff, handoffRead, ratingText, upsideText } from './book.utils.js'
import { handoffTurn } from '../MentorSurface/mentorSurface.utils.js'

test("a book row's result: ✓ hit / ✗ broken / expired once settled; live, its move since set, toned by SPY; level is neither", () => {
    assert.equal(bookResult({ state: 'hit', since_set_pct: 20 }).text, '✓ hit')
    assert.equal(bookResult({ state: 'broken' }).tone, 'bad')
    assert.equal(bookResult({ state: 'expired' }).text, 'expired')
    const live = bookResult({ state: 'live', since_set_pct: 4.2, vs_spy: -1.3, spy_since_pct: 5.5, set_at: '2026-09-01T14:00:00Z' })
    assert.deepEqual([live.text, live.tone], ['+4.2% (-1.3%)', 'bad'])
    assert.match(live.title, /Since the target was set \(2026-09-01\): \+4\.2%; SPY \+5\.5%/)
    assert.equal(bookResult({ state: 'live', since_set_pct: null }).text, '—')
    assert.equal(bookResult({ state: 'live', since_set_pct: 0, vs_spy: 0, spy_since_pct: 0, set_at: '2026-10-23' }).tone, 'dim')
})

test('where a name came from: the network\'s call (still or no longer), the strategist\'s, or the desk', () => {
    assert.equal(bookOrigin({ origin: { source: 'desk' } }).text, 'desk')
    const net = { source: 'network', subject: 'Oil', kind: 'industry', verdict: 'swing', p: 0.65, as_of: '2026-11-27' }
    assert.deepEqual(bookOrigin({ symbol: 'EOG', origin: net }), { text: 'Oil', title: 'The situation network calls the industry Oil to win (65%), near term (0–6 months) (run of 2026-11-27) → the analyst' })
    assert.match(bookOrigin({ symbol: 'QBTS', origin: { ...net, kind: 'company', subject: 'QBTS', verdict: 'long_term', still: false } }).title, /call on QBTS itself to win \(65%\), long term \(6–24 months\); it no longer makes that call — off the Long term list/)
    assert.match(bookOrigin({ origin: { source: 'pythia', subject: 'Rails', kind: 'industry' } }).title, /industry strategist's call on the industry Rails/)
})

test("the house's analyst's rows: their origin reads Forecast with his why; his SELL is handed off as a short, his buy as a long", () => {
    assert.deepEqual(bookOrigin({ origin: { source: 'prometheus', why: 'orders outrun the grid' } }), { text: 'Analysis', title: 'Our analysis department: orders outrun the grid' })
    assert.deepEqual(bookOrigin({ origin: { source: 'prometheus' } }), { text: 'Analysis', title: 'Our analysis department' })
    const his = (rating) => ({ symbol: 'PWR', rating, origin: { source: 'prometheus' }, price_target: { value: 600 } })
    assert.equal(bookHandoff(his('sell'), 'swing').direction, 'short')
    assert.equal(bookHandoff(his('strong_sell'), 'swing').direction, 'short')
    assert.equal(bookHandoff(his('buy'), 'swing').direction, 'long')
    assert.equal(bookHandoff({ ...his('sell'), origin: { source: 'network' } }, 'swing').direction, 'long', 'only his verdicts are sides')
})

test("a book row's timing: Now, or Wait and for what, or Against — everything said in the title and the page's line", () => {
    const wait = bookTiming({ timing: { verdict: 'wait', wait_for: 'a pullback to 41.20', why: 'stretched over its 20-day', wrong_if: 'it runs past 50', week: '2026-11-02' } })
    assert.deepEqual([wait.text, wait.cls, wait.week], ['Wait', 'fv-timing fv-timing--wait', 'week of 2026-11-02'])
    assert.equal(wait.title, "The trader's timing read (week of 2026-11-02): wait for a lower price — Wait for a pullback to 41.20. — stretched over its 20-day — Wrong if: it runs past 50")
    assert.equal(wait.line, 'Wait — for a pullback to 41.20. stretched over its 20-day Wrong if: it runs past 50')
    const odds = bookTiming({ timing: { verdict: 'wait_odds', why: 'The analyst\'s Buy stands; the network does not call it to win yet.' } })
    assert.match(odds.line, /^Wait — for the network to call it\. The analyst/)
    const against = bookTiming({ timing: { verdict: 'against', why: 'The situation network calls its industry Banks to lose.' } })
    assert.deepEqual([against.text, against.line], ['Against', 'Against. The situation network calls its industry Banks to lose.'])
    const now = bookTiming({ timing: { verdict: 'now', why: 'a base that held' } })
    assert.deepEqual([now.text, now.cls, now.line], ['Now', 'fv-timing fv-timing--now', 'Now. a base that held'])
    assert.equal(bookTiming({ timing: { verdict: 'maybe' } }), null)
    assert.equal(bookTiming({}), null)
})

test('Covered companies: every live row of both books, tagged with its book; the cells in words', () => {
    const rows = coveredRows({ swing: [{ symbol: 'A' }], long_term: [{ symbol: 'B' }] })
    assert.deepEqual(rows, [{ symbol: 'A', book: 'swing' }, { symbol: 'B', book: 'long_term' }])
    assert.deepEqual(coveredRows(null), [])
    assert.deepEqual(['strong_buy', 'buy', 'hold', 'sell'].map(rating => isBuy({ rating })), [true, true, false, false])
    assert.equal(ratingText({ rating: 'strong_buy' }), 'strong buy')
    assert.deepEqual([upsideText({ upside_pct: 18.4 }), upsideText({ upside_pct: -3 }), upsideText({})], ['+18%', '-3%', null])
})

test("Build a setup: a book row goes to Mentor as which list with the thesis in numbers, no lens; nothing without a name or a list", () => {
    const row = { symbol: 'CHN', rating: 'strong_buy', target: 130, target_date: '2027-03-01', origin: { source: 'network', why: 'the leader' } }
    // "valued at", never "target": the sentence goes out as the user's (NXST, 2026-10-31).
    assert.equal(handoffRead(row, 'swing'), 'rated strong buy by the analyst, valued at 130.00 by 2027-03-01 (a swing name) — the leader')
    const t = handoffTurn(bookHandoff(row, 'long_term'))
    assert.deepEqual(t.seed.book, { column: 'long_term' })
    assert.equal(t.seed.direction, 'long')
    assert.equal('recommended_mode' in t.seed, false)
    assert.equal(bookHandoff({}, 'swing'), null)
    assert.equal(bookHandoff(row, 'covered'), null)
})

test("a company page hands off the row its header shows: by the horizon's day, else the first not a hold, else the first", () => {
    // SPCX, 2026-12-04: the header said BUY until Jun 30, 2027; Build sent the Swing row's hold.
    const swing = { symbol: 'SPCX', book: 'swing', rating: 'hold', target_date: '2027-03-31' }
    const long = { symbol: 'SPCX', book: 'long_term', rating: 'buy', target_date: '2027-06-30' }
    assert.equal(pageRow([swing, long], { verdict: 'buy', ends_on: '2027-06-30' }), long)
    assert.equal(pageRow([swing, long], { verdict: 'hold', ends_on: '2027-03-31T00:00:00Z' }), swing)
    assert.equal(pageRow([swing, long], { verdict: 'buy', ends_on: '2027-12-31' }), long, 'no row on that day: the first not a hold')
    assert.equal(pageRow([swing, long]), long)
    assert.equal(pageRow([swing]), swing)
    assert.equal(pageRow([]), null)
    assert.equal(pageRow(null), null)
})
