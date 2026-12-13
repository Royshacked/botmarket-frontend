// The house's trade in plain words (HouseTrade.jsx) — the helpers, pure.

const DO = Object.freeze({ buy: 'We would buy', hold: 'We would stay out for now', sell: 'We would sell (bet on a fall)' })
export const VERDICT_LABEL = Object.freeze({ buy: 'buy', hold: 'hold', sell: 'sell' })

/** A date as "Mar 1, 2027". Pure. */
export function dayText(d) {
    const t = Date.parse(`${d}T12:00:00Z`)
    return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : String(d ?? '')
}

/** A price rounded the way a person says it: "$1,120", "$35", "$4.20". Pure. */
export function moneyText(x) {
    if (!Number.isFinite(x)) return null
    const v = x >= 100 ? Math.round(x) : x >= 10 ? Math.round(x * 2) / 2 : Math.round(x * 100) / 100
    return `$${v.toLocaleString('en-US', { maximumFractionDigits: x >= 100 ? 0 : 2 })}`
}

/** A chance in words with its number: "likely (about 60%)". Pure. */
export function chanceText(p) {
    if (!Number.isFinite(p)) return ''
    const n = Math.round(p * 100)
    const word = n >= 70 ? 'very likely' : n >= 50 ? 'likely' : n >= 30 ? 'a real chance' : n >= 15 ? 'possible' : 'unlikely'
    return `${word} (about ${n}%)`
}

/** One horizon's head line: "Until Mar 1, 2027 — we would buy. We see the price at about $130 (up 18%)." Pure. */
export function horizonLine(h) {
    const what = `${DO[h.verdict] ?? h.verdict}`
    const n = Number.isFinite(h.implied_pct) ? Math.round(h.implied_pct) : null
    const move = n == null ? null : n === 0 ? 'about today’s price' : n > 0 ? `up ${n}% from today` : `down ${-n}% from today`
    const price = h.pt ? ` We see the price at about ${moneyText(h.pt)}${move ? ` (${move})` : ''}.` : ' Nothing should decide it before then.'
    return `Until ${dayText(h.ends_on)} — ${what.charAt(0).toLowerCase()}${what.slice(1)}.${price}`
}

/**
 * One way it could go: his picture, its chance in words, and the price — unless his picture already names one (he
 * writes "shares could fall to about $550"; a second "$546" beside it only confuses). Pure.
 */
export function scenarioLine(s) {
    const label = String(s?.label ?? '').trim().replace(/[.!]+$/, '')
    const price = s?.price && !/\$\s?\d/.test(label) ? `, about ${moneyText(s.price)}` : ''
    return `${label} — ${chanceText(s?.p)}${price}`
}

/**
 * The verdict chip on the page's header: his nearest call that is not a hold, else hold. `later` when a nearer horizon
 * is a hold — the page then says WAIT first, never a bare BUY (Roy, 2026-12-08, QUBT: "hard to understand if to buy or
 * not and when"). Pure.
 */
export function headVerdict(trade) {
    const hs = trade?.horizons ?? []
    const i = hs.findIndex(x => x.verdict !== 'hold')
    const h = i >= 0 ? hs[i] : hs[0]
    return h ? { verdict: h.verdict, ends_on: h.ends_on, later: i > 0 } : null
}

/** A horizon's chance to rise and to fall: the backend's, else summed from its paths; null when neither is there. Pure. */
export function horizonChances(h) {
    const has = (h?.scenarios ?? []).length > 0
    const sum = (d) => (has ? (h.scenarios).filter(s => s.direction === d).reduce((t, s) => t + (Number.isFinite(s.p) ? s.p : 0), 0) : null)
    return { rise: Number.isFinite(h?.rise) ? h.rise : sum('up'), fall: Number.isFinite(h?.fall) ? h.fall : sum('down') }
}

const pctN = (p) => `${Math.round((p ?? 0) * 100)}%`

/**
 * THE OPENING LINES on a company with the house's trade (Roy, 2026-12-08): the analyst's own odds per horizon — the one
 * result, the network's odds being what he worked from. "Until Mar 8, 2027: rise 30%, fall 45%". Pure.
 */
export function tradeTermLines(trade) {
    return (trade?.horizons ?? []).map(h => {
        const { rise, fall } = horizonChances(h)
        return rise != null && fall != null
            ? `Until ${dayText(h.ends_on)}: rise ${pctN(rise)}, fall ${pctN(fall)}`
            : `Until ${dayText(h.ends_on)}: nothing should decide it before then`
    })
}

// His words as he wrote them — a company's name keeps its capital ("Alphabet's results"); only the end stop goes.
const lc = (s) => String(s ?? '').trim().replace(/[.!]+$/, '')

/**
 * THE HEADLINE FROM PROTEUS'S ENTRY (the timing step, Roy 2026-12-13: "so the BUY NOW or WAIT UNTIL… actually mean
 * something"): "Buy now." only at today's price; "Buy on a dip to $22.74"; "Buy on a close above $31"; a plan armed on a
 * day "from Jan 20"; an order for an event "before the results on Feb 10". `act` — "Buy" / "Sell (bet on a fall)". Pure.
 */
export function entryHead(s, side = 'long', act = 'Buy') {
    const e = s?.entry
    if (!e || (e.kind === 'now' && (!s.when || s.when.kind === 'now'))) return `${act} now.`
    const short = side === 'short'
    const how = e.kind === 'limit' ? `on a ${short ? 'rise' : 'dip'} to ${moneyText(e.price)}`
        : e.kind === 'break' ? `on a ${e.chart === 'week' ? 'weekly ' : ''}close ${short ? 'below' : 'above'} ${moneyText(e.price)}` : 'at today’s price'
    // A plan that waits is WATCHED from now (Roy, 2026-12-13: "buy if close above…" read as buy now): said so, with the
    // day it lapses; one that starts on a day says that day instead.
    const lead = s.when?.kind === 'date' && s.when.on ? `From ${dayText(s.when.on)}` : 'Watching now'
    const until = s.valid_until ? `, until ${dayText(s.valid_until)}` : ''
    const before = s.before?.on ? ` — before ${lc(s.before.what) || 'the event'} on ${dayText(s.before.on)}` : ''
    return `${lead}: ${act.charAt(0).toLowerCase()}${act.slice(1)} ${how}${until}${before}.`
}

/**
 * The plan the headline reads: the one worth most — its expected value (win × reward : risk − lose) × its chance to fill,
 * as his own WORTH (proteus model.worthOf); the first when no odds are known. Pure.
 */
export function bestPlan(scenarios = []) {
    const worth = (s) => { const o = s?.odds; return o && [o.win, o.lose, o.fill, s.rr].every(Number.isFinite) ? (o.win * s.rr - o.lose) * o.fill : null }
    let best = scenarios[0] ?? null, w = worth(best)
    for (const s of scenarios.slice(1)) { const x = worth(s); if (x != null && (w == null || x > w)) { best = s; w = x } }
    return best
}

/**
 * THE BOTTOM LINE at the top of a company page (Roy, 2026-12-08): what to do now, and when that changes — from the trade
 * and its setup alone, so it never says other than they do. → `{ head, lines: [...] }`, or null without a trade. Pure.
 */
export function bottomLine(trade, setups = null) {
    const hs = trade?.horizons ?? []
    if (!hs.length) return null
    const i = hs.findIndex(h => h.verdict !== 'hold')
    const lines = []
    if (i < 0) {
        lines.push(`We see no trade on it until ${dayText(hs[hs.length - 1].ends_on)}.`)
        if (hs[0].decided_by) lines.push(`What could change that: ${lc(hs[0].decided_by)}.`)
        return { head: 'Don’t buy now.', lines }
    }
    const h = hs[i], { rise, fall } = horizonChances(h)
    const buy = h.verdict === 'buy'
    // No odds known (no paths, none sent): said as nothing, never "0% / 0%" (CR 2026-12-08).
    const odds = rise == null || fall == null ? '' : buy ? `; ${pctN(rise)} chance it rises, ${pctN(fall)} it falls` : `; ${pctN(fall)} chance it falls, ${pctN(rise)} it rises`
    // Rounded BEFORE its direction: −0.3% is "about today's price", never "down 0%" (as horizonLine says it).
    const n = Number.isFinite(h.implied_pct) ? Math.round(h.implied_pct) : null
    const move = n == null ? '' : n === 0 ? ' (about today’s price)' : ` (${n > 0 ? 'up' : 'down'} ${Math.abs(n)}%)`
    const target = h.pt ? `about ${moneyText(h.pt)}${move} by ${dayText(h.ends_on)}` : `by ${dayText(h.ends_on)}`
    const low = h.conviction === 'low' ? ' Low confidence.' : ''
    const s = setupFor(setups, h.ends_on)
    const act = buy ? 'Buy' : 'Sell (bet on a fall)'
    const side = s?.side ?? (buy ? 'long' : 'short')
    const plan = s?.setup ? bestPlan(s.scenarios ?? []) : null
    // A HOLD before the BUY: with his plan on the longer horizon the entry is his to time (it may well be now); without
    // one, the wait the horizons show.
    if (i > 0 && plan && !plan.filled) {
        const wait = hs[i - 1]
        lines.push(`Not for a short hold: we see no gain by ${dayText(wait.ends_on)}.`)
        lines.push(`For the longer hold we see ${target}${odds}.${low}`)
        lines.push(`Entry: ${planLine(plan, side)}`)
        return { head: entryHead(plan, side, act), lines }
    }
    if (i > 0) {
        const wait = hs[i - 1]
        lines.push(`When: after ${dayText(wait.ends_on)}.${wait.decided_by ? ` What decides it: ${lc(wait.decided_by)}.` : ''}`)
        lines.push(`Then we would ${buy ? 'buy' : 'sell (bet on a fall)'}: ${target}${odds}.${low}`)
        return { head: `Don’t ${buy ? 'buy' : 'sell'} now — wait.`, lines }
    }
    lines.push(`We see ${target}${odds}.${low}`)
    // The entry is the setup's (its first plan), or said missing — never a bare "buy now" with no way in: no setup read
    // yet is a wait too (CR 2026-12-08). A plan already filled says we are in.
    const filled = (s?.scenarios ?? []).find(x => x.filled)
    if (s?.setup && filled) lines.push(`We are in: ${side === 'short' ? 'sold short' : 'bought'} ${dayText(filled.filled.date)} at ${moneyText(filled.filled.price)}.`)
    else if (s?.setup && s.scenarios?.length) lines.push(`Entry: ${planLine(plan, side)}`)
    else {
        lines.push(s ? 'Entry: the chart offers no good entry yet — we will show one when it does.' : 'Entry: no plan on it yet — we will show one when there is.')
        return { head: `${act} — but wait for an entry.`, lines }
    }
    return { head: filled ? `${act} — we are in.` : entryHead(plan, side, act), lines }
}

// ─── THE HOUSE'S SETUP (backend services/proteus/view.setupsView; proteus-setup-layer.md §6 6) ───

const PLAN = 'ABCD'

/** How to get in, in words: "at today's price", "at about $296 or lower", "on a daily close above $346". Pure. */
export function entryText(e, side = 'long') {
    if (!e) return ''
    if (e.kind === 'now') return `at today’s price (about ${moneyText(e.price)})`
    if (e.kind === 'limit') return `at about ${moneyText(e.price)} or ${side === 'short' ? 'higher' : 'lower'}`
    return `on a ${e.chart === 'week' ? 'weekly' : 'daily'} close ${side === 'short' ? 'below' : 'above'} ${moneyText(e.price)}`
}

/** When the plan starts, in words — or null when it starts now (or its entry already says the close it waits for). Pure. */
export function whenText(w, e) {
    if (!w || w.kind === 'now') return null
    if (w.kind === 'date') return `Starts ${dayText(w.on)}${w.why ? ` — ${w.why.replace(/[.!]+$/, '')}` : ''}.`
    if (e?.kind === 'break' && Math.abs((w.level ?? 0) - (e.price ?? 0)) < 0.01) return null
    return `Starts after a ${w.chart === 'week' ? 'weekly' : 'daily'} close ${w.dir === 'over' ? 'above' : 'below'} ${moneyText(w.level)}.`
}

/** One plan in a sentence: "Buy at about $296 or lower; stop at $274; take profit at $364." Pure. */
export function planLine(s, side = 'long') {
    const act = side === 'short' ? 'Sell short' : 'Buy'
    const tg = (s.targets ?? []).map(moneyText).filter(Boolean)
    const take = tg.length ? `; take profit at ${tg.join(', then ')}` : ''
    return `${act} ${entryText(s.entry, side)}; stop at ${moneyText(s.stop)}${take}.`
}

/** The plan's title: "Plan A". Pure. */
export const planName = (i) => `Plan ${PLAN[i] ?? i + 1}`

/** How the plans relate, in words — null for one. Pure. */
export function relationText(h) {
    if ((h?.scenarios ?? []).length < 2) return null
    return h.relation === 'together' ? 'Both plans together, each with part of the money.' : 'One or the other: whichever starts first cancels the rest.'
}

/** The setup for a horizon of the trade (matched by its end date). Pure. */
export const setupFor = (setups, ends_on) => (setups?.horizons ?? []).find(h => h.ends_on === ends_on) ?? null
