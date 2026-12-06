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

/** The verdict chip on the page's header: his nearest call that is not a hold, else hold. Pure. */
export function headVerdict(trade) {
    const h = (trade?.horizons ?? []).find(x => x.verdict !== 'hold') ?? trade?.horizons?.[0]
    return h ? { verdict: h.verdict, ends_on: h.ends_on } : null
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
