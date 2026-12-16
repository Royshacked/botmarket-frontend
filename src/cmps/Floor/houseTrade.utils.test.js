// The house's trade in plain words (houseTrade.utils.js). Node's built-in harness.
import test from 'node:test'
import assert from 'node:assert/strict'
import { dayText, moneyText, chanceText, horizonLine, headVerdict, scenarioLine, bottomLine, tradeTermLines, horizonChances, entryHead, bestPlan, actionSentence, expectedText, rowReturn, windowReturn, tradeOptions } from './houseTrade.utils.js'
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
    assert.deepEqual(headVerdict({ horizons: [{ ends_on: 'a', verdict: 'hold' }, { ends_on: 'b', verdict: 'buy' }] }), { verdict: 'buy', ends_on: 'b', later: true })
    assert.equal(headVerdict({ horizons: [] }), null)
})

test("a book row of the house's analyst: its origin, and a SELL hands Mentor a short", () => {
    const row = { symbol: 'HCI', rating: 'sell', target: 172, origin: { source: 'prometheus', why: 'catastrophe risk' } }
    assert.deepEqual(bookOrigin(row), { text: 'Analysis', title: 'Our analysis department: catastrophe risk' })
    assert.equal(bookHandoff(row, 'long_term').direction, 'short')
    assert.equal(bookHandoff({ ...row, rating: 'buy' }, 'long_term').direction, 'long')
    assert.equal(bookHandoff({ ...row, origin: { source: 'desk' } }, 'long_term').direction, 'long', 'the old coverage as before')
})

test('a way it could go: the chance in words, the price only when his picture names none (the PWR drive, 2026-12-04)', () => {
    assert.equal(scenarioLine({ label: 'If backlog falls short, shares could fall to about $550.', p: 0.25, price: 546 }), 'If backlog falls short, shares could fall to about $550 — possible (about 25%)')
    assert.equal(scenarioLine({ label: 'If lending stays strong, shares could rise', p: 0.6, price: 280 }), 'If lending stays strong, shares could rise — likely (about 60%), about $280')
})

test('the house\'s setup in plain words: the entry, the plan, when it starts, how the plans relate', async () => {
    const { entryText, planLine, whenText, relationText, setupFor, planName } = await import('./houseTrade.utils.js')
    assert.equal(entryText({ kind: 'now', price: 317.18 }), 'at today’s price (about $317)')
    assert.equal(entryText({ kind: 'limit', price: 296.39 }), 'at about $296 or lower')
    assert.equal(entryText({ kind: 'limit', price: 296.39 }, 'short'), 'at about $296 or higher')
    assert.equal(entryText({ kind: 'break', price: 369.82, chart: 'week' }), 'on a weekly close above $370')
    assert.equal(planLine({ entry: { kind: 'limit', price: 296.39 }, stop: 273.77, targets: [364.25, 386.48] }), 'Buy at about $296 or lower; stop at $274; take profit at $364, then $386.')
    assert.equal(planLine({ entry: { kind: 'limit', price: 105 }, stop: 110, targets: [90] }, 'short'), 'Sell short at about $105 or higher; stop at $110; take profit at $90.')
    assert.equal(whenText({ kind: 'now' }), null)
    assert.equal(whenText({ kind: 'date', on: '2026-12-10', why: 'after the report.' }), 'Starts Dec 10, 2026 — after the report.')
    assert.equal(whenText({ kind: 'close', chart: 'day', dir: 'over', level: 346.06 }, { kind: 'break', price: 346.06 }), null, 'the break already says it')
    assert.equal(whenText({ kind: 'close', chart: 'week', dir: 'under', level: 278 }, { kind: 'limit', price: 270 }), 'Starts after a weekly close below $278.')
    assert.equal(relationText({ scenarios: [{}] }), null)
    assert.match(relationText({ scenarios: [{}, {}], relation: 'alternatives' }), /whichever starts first cancels/)
    assert.equal(setupFor({ horizons: [{ ends_on: '2027-03-31', x: 1 }] }, '2027-03-31').x, 1)
    assert.equal(setupFor(null, '2027-03-31'), null)
    assert.equal(planName(1), 'Plan B')
})

// ─── THE BOTTOM LINE and his odds up top (Roy, 2026-12-08, QUBT) ───

const H = (ends_on, verdict, scen, extra = {}) => ({ ends_on, verdict, scenarios: scen, ...extra })
const UPDOWN = (u, d) => [{ key: 'u', direction: 'up', p: u }, { key: 'd', direction: 'down', p: d }, { key: 'f', direction: 'flat', p: Math.round((1 - u - d) * 100) / 100 }]

test('the header: a call after a hold reads WAIT first', () => {
    assert.deepEqual(headVerdict({ horizons: [H('2027-03-08', 'hold', []), H('2027-06-30', 'buy', [])] }), { verdict: 'buy', ends_on: '2027-06-30', later: true })
    assert.equal(headVerdict({ horizons: [H('2027-03-08', 'buy', [])] }).later, false)
})

test('his odds per horizon are the opening lines; a quiet horizon says so', () => {
    const t = { horizons: [H('2027-03-08', 'hold', UPDOWN(0.3, 0.45)), H('2027-06-30', 'hold', [])] }
    assert.deepEqual(tradeTermLines(t), ['Until Mar 8, 2027: rise 30%, fall 45%', 'Until Jun 30, 2027: nothing should decide it before then'])
    assert.deepEqual(horizonChances({ rise: 0.6, fall: 0.2, scenarios: UPDOWN(0.1, 0.1) }), { rise: 0.6, fall: 0.2 }, 'the backend\'s numbers first')
})

test('the bottom line: no trade → don\'t buy, and what could change it', () => {
    const b = bottomLine({ horizons: [H('2027-03-08', 'hold', UPDOWN(0.3, 0.45), { decided_by: 'QUBT\'s March 1 quarterly results.' }), H('2027-06-30', 'hold', UPDOWN(0.25, 0.4))] })
    assert.equal(b.head, 'Don’t buy now.')
    assert.deepEqual(b.lines, ['We see no trade on it until Jun 30, 2027.', 'What could change that: QUBT\'s March 1 quarterly results.'], 'a ticker keeps its capitals')
})

test('the bottom line: a buy after a hold → wait, when, then the buy with its odds', () => {
    const b = bottomLine({ horizons: [H('2027-03-08', 'hold', UPDOWN(0.3, 0.45), { decided_by: 'The March 1 report' }),
        H('2027-06-30', 'buy', UPDOWN(0.55, 0.3), { pt: 6.92, implied_pct: 23, conviction: 'low' })] })
    assert.equal(b.head, 'Don’t buy now — wait.')
    assert.deepEqual(b.lines, ['When: after Mar 8, 2027. What decides it: The March 1 report.', 'Then we would buy: about $6.92 (up 23%) by Jun 30, 2027; 55% chance it rises, 30% it falls. Low confidence.'])
})

test('the bottom line: a buy now with its entry from the setup — or waiting for one', () => {
    const t = { horizons: [H('2027-06-30', 'buy', UPDOWN(0.6, 0.25), { pt: 130, implied_pct: 18, conviction: 'medium' })] }
    const plan = { horizons: [{ ends_on: '2027-06-30', setup: true, side: 'long', scenarios: [{ entry: { kind: 'limit', price: 104 }, stop: 96, targets: [128] }] }] }
    const b = bottomLine(t, plan)
    assert.equal(b.head, 'Watching now: buy on a dip to $104.', 'a limit is a dip, never "now"')
    assert.deepEqual(b.lines, ['We see about $130 (up 18%) by Jun 30, 2027; 60% chance it rises, 25% it falls.', 'Entry: Buy at about $104 or lower; stop at $96; take profit at $128.'])
    const none = bottomLine(t, { horizons: [{ ends_on: '2027-06-30', setup: null, why: 'too extended' }] })
    assert.equal(none.head, 'Buy — but wait for an entry.')
    assert.match(none.lines[1], /no good entry yet/)
    assert.equal(bottomLine(t).head, 'Buy — but wait for an entry.', 'no setup read: a wait too')
    assert.equal(bottomLine({ horizons: [] }), null)
})

test('the bottom line (CR 2026-12-08): no setup read is a wait too; a near-zero move is today\'s price; no odds is said as none; a sell\'s entry is a short; a filled plan says we are in', () => {
    const buyNow = (extra = {}) => ({ horizons: [H('2027-06-30', 'buy', UPDOWN(0.6, 0.25), { pt: 100, implied_pct: -0.3, ...extra })] })
    const none = bottomLine(buyNow())
    assert.equal(none.head, 'Buy — but wait for an entry.')
    assert.deepEqual(none.lines, ['We see about $100 (about today’s price) by Jun 30, 2027; 60% chance it rises, 25% it falls.', 'Entry: no plan on it yet — we will show one when there is.'])
    const noOdds = bottomLine({ horizons: [H('2027-06-30', 'buy', [], { pt: 120, implied_pct: 20 })] })
    assert.equal(noOdds.lines[0], 'We see about $120 (up 20%) by Jun 30, 2027.')
    assert.deepEqual(tradeTermLines({ horizons: [H('2027-06-30', 'buy', [], { rise: 0.5, fall: 0.3 })] }), ['Until Jun 30, 2027: rise 50%, fall 30%'], 'the backend\'s odds without paths')
    const sell = { horizons: [H('2027-06-30', 'sell', UPDOWN(0.2, 0.6), { pt: 80, implied_pct: -20 })] }
    const plan = { horizons: [{ ends_on: '2027-06-30', setup: true, scenarios: [{ entry: { kind: 'limit', price: 104 }, stop: 110, targets: [85] }] }] }
    assert.match(bottomLine(sell, plan).lines[1], /^Entry: Sell short at about \$104 or higher/)
    const inIt = { horizons: [{ ends_on: '2027-06-30', setup: true, side: 'long', scenarios: [{ entry: { kind: 'now', price: 98 }, stop: 90, targets: [120], filled: { date: '2026-12-02', price: 98.5 } }] }] }
    assert.equal(bottomLine(buyNow(), inIt).lines[1], 'We are in: bought Dec 2, 2026 at $98.5.')
    assert.equal(bottomLine(buyNow(), inIt).head, 'Buy — we are in.')
})

test('the headline follows Proteus\'s entry (the timing step): now only at today\'s price; a dip, a close, a day, an order for an event', () => {
    const S = (x) => ({ entry: { kind: 'limit', price: 22.74 }, stop: 20, targets: [29], ...x })
    assert.equal(entryHead(S({ entry: { kind: 'now', price: 25 } })), 'Buy now.')
    // A plan that waits is watched from now, with the day it lapses (Roy, 2026-12-13: "buy if close above…" read as buy now).
    assert.equal(entryHead(S({ valid_until: '2027-03-31' })), 'Watching now: buy on a dip to $22.5, until Mar 31, 2027.')
    assert.equal(entryHead(S({ entry: { kind: 'break', price: 31, chart: 'week' }, valid_until: '2027-03-31' })), 'Watching now: buy on a weekly close above $31, until Mar 31, 2027.')
    assert.equal(entryHead(S({ entry: { kind: 'limit', price: 104 } }), 'short', 'Sell (bet on a fall)'), 'Watching now: sell (bet on a fall) on a rise to $104.')
    assert.equal(entryHead(S({ when: { kind: 'date', on: '2027-01-20' }, valid_until: '2027-02-09', before: { on: '2027-02-10', what: 'the results' } })), 'From Jan 20, 2027: buy on a dip to $22.5, until Feb 9, 2027 — before the results on Feb 10, 2027.')
    // A HOLD before the BUY with his plan: his entry decides, the short hold said as no gain.
    const t = { horizons: [H('2027-02-04', 'hold', UPDOWN(0.4, 0.4)), H('2028-02-05', 'buy', UPDOWN(0.6, 0.25), { pt: 130, implied_pct: 18 })] }
    const b = bottomLine(t, { horizons: [{ ends_on: '2028-02-05', setup: true, side: 'long', scenarios: [S({ entry: { kind: 'now', price: 110 } })] }] })
    assert.equal(b.head, 'Buy now.')
    assert.equal(b.lines[0], 'Not for a short hold: we see no gain by Feb 4, 2027.')
    assert.equal(bottomLine(t).head, 'Don’t buy now — wait.', 'no plan: the wait the horizons show')
    // The plan worth most leads: B's (0.6 × 3 − 0.3) × 0.9 = 1.35 beats A's (0.5 × 4 − 0.4) × 0.3 = 0.48.
    const A = S({ rr: 4, odds: { win: 0.5, lose: 0.4, fill: 0.3 } }), B = S({ entry: { kind: 'break', price: 31 }, rr: 3, odds: { win: 0.6, lose: 0.3, fill: 0.9 } })
    assert.equal(bestPlan([A, B]), B)
    assert.equal(bestPlan([S(), B]), B, 'a plan with no odds loses to one with')
    const one = { horizons: [H('2027-06-30', 'buy', UPDOWN(0.6, 0.25), { pt: 130, implied_pct: 18 })] }
    assert.equal(bottomLine(one, { horizons: [{ ends_on: '2027-06-30', setup: true, side: 'long', scenarios: [A, B] }] }).head, 'Watching now: buy on a close above $31.')
})

test('what to do in one sentence (Roy 2026-12-14): when and how in, hold to when, the targets and stop, the move and its chance', () => {
    const t = { horizons: [H('2027-03-08', 'hold', UPDOWN(0.3, 0.3)), H('2027-12-31', 'buy', UPDOWN(0.62, 0.2), { pt: 130, implied_pct: 25 })] }
    const sv = (p) => ({ horizons: [{ ends_on: '2027-12-31', setup: true, side: 'long', scenarios: [p] }] })
    const plan = { entry: { kind: 'limit', price: 100 }, stop: 90, targets: [120, 140], when: { kind: 'date', on: '2027-03-06' }, before: { on: '2027-03-09', what: 'the March report' }, odds: { fill: 0.7, win: 0.55, lose: 0.45 }, rr: 2 }
    assert.equal(actionSentence(t, sv(plan)), 'Buy from Mar 6, 2027 on a dip to $100, before the March report on Mar 9, 2027, and hold to Dec 31, 2027 with 2 targets at $120 and $140, stop at $90. That is a 20% rise to the first target, and there is a 55% chance it gets there.')
    assert.equal(actionSentence(t, sv({ entry: { kind: 'now', price: 100 }, stop: 90, targets: [115], when: { kind: 'now' }, odds: null })), 'Buy now at today’s price (about $100), and hold to Dec 31, 2027 with a target at $115, stop at $90. That is a 15% rise.')
    assert.equal(actionSentence(t, sv({ ...plan, filled: { date: '2027-03-10', price: 101 } })), 'We are in since Mar 10, 2027 at $101: hold to Dec 31, 2027, with 2 targets at $120 and $140, stop at $90. That is a 19% rise to the first target, and there is a 55% chance it gets there.')
    // No plan: when (after the hold before it), the trade's target and odds.
    assert.equal(actionSentence(t, null), 'Buy after Mar 8, 2027 and hold to Dec 31, 2027 for a target of about $130 — a 25% rise, with a 62% chance it rises.')
    assert.equal(actionSentence({ horizons: [H('2027-06-30', 'hold', UPDOWN(0.3, 0.3))] }), 'Nothing to do for now — we see no trade on it until Jun 30, 2027.')
    assert.equal(actionSentence({ horizons: [] }), null)
})

test('the sentence says "an 18%", "a 20%"', () => {
    const t = { horizons: [H('2027-06-30', 'buy', UPDOWN(0.6, 0.2), { pt: 118, implied_pct: 18 })] }
    assert.match(actionSentence(t, null), /— an 18% rise/)
    const sv = { horizons: [{ ends_on: '2027-06-30', setup: true, side: 'long', scenarios: [{ entry: { kind: 'now', price: 100 }, stop: 90, targets: [120], when: { kind: 'now' } }] }] }
    assert.match(actionSentence(t, sv), /That is a 20% rise\./)
})

test('several plans on one horizon: each led by its name, the best first, the other as "Or —"', async () => {
    const { tradeOptions } = await import('./houseTrade.utils.js')
    const p = (label, price, win) => ({ label, entry: { kind: 'limit', price }, stop: 54.5, targets: [66], when: { kind: 'now' }, odds: { fill: 1, win, lose: 1 - win }, rr: 1.5 })
    const t = { horizons: [H('2027-03-31', 'buy', UPDOWN(0.6, 0.2))] }
    const sv = { horizons: [{ key: 'h1', ends_on: '2027-03-31', setup: true, side: 'long', scenarios: [p('Dip after a steady report', 57.5, 0.38), p('Small dip after a strong report', 61, 0.66)] }] }
    const [o] = tradeOptions(t, sv, '2026-12-14')
    assert.match(o.text, /^Small dip after a strong report: buy on a dip to \$61, .* Or — dip after a steady report: buy on a dip to \$57\.5, /)
    assert.equal(o.build, 'h1'); assert.equal(o.label, 'Swing — to Mar 31, 2027')
})

test('the expected return (Roy, 2026-12-15): the size of return shown — in the what-to-do text, the row and each window', () => {
    const h = { ends_on: '2027-06-01', verdict: 'buy', pt: 120, implied_pct: 18, expected: { pct: 6.4, market: 3.1, network: 3.3, by: '2027-06-01' } }
    assert.equal(expectedText(h), ' Expected return: about +6% by Jun 1, 2027 — the average over every way it could go, the market’s part included.')
    assert.equal(expectedText({ ...h, expected: { pct: -2.6, by: '2027-06-01' } }).startsWith(' Expected return: about −3%'), true)
    assert.equal(expectedText({ ...h, expected: { pct: 0.2 } }).startsWith(' Expected return: about flat by Jun 1, 2027'), true)
    assert.equal(expectedText({ ...h, expected: null }), '')
    assert.equal(expectedText({ ...h, expected: { pct: 6.4, market: 0, network: 6.4, by: '2027-06-01' } }), ' Expected return: about +6% by Jun 1, 2027 — the average over every way it could go.', 'the market part set aside: not named')
    assert.equal(rowReturn(h), 'expected +6%')
    assert.equal(rowReturn({ ...h, expected: null }), '+18%', 'none: his target\'s, as before')
    assert.equal(rowReturn({}), '')
    assert.equal(windowReturn({ to: '2027-06-01', expected: { pct: 6.4, by: '2027-06-01' } }), 'expected about +6% by Jun 1, 2027 · ')
    assert.equal(windowReturn({ to: '2027-06-01' }), '')
    const opts = tradeOptions({ horizons: [h] }, null, '2026-12-15')
    assert.match(opts[0].text, /Expected return: about \+6% by Jun 1, 2027/)
})
