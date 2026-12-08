// TODAY'S LIST in words (TodayPanel; docs/design/today-list.md §5 — the rows agreed with Roy, 2026-12-08): the verdict and
// its horizon, price → target, THE ODDS, the plan and its odds, its state. Pure.

import { dayText, moneyText, entryText } from './houseTrade.utils.js'

/** Where the day's list was last opened (the header button pulses until today's is). */
export const SEEN_KEY = 'todayList:seen'

const pctNum = (p) => (Number.isFinite(p) ? Math.round(p * 100) : null)

/** "BUY · until Feb 10, 2027". Pure. */
export function verdictText(p) {
    return `${String(p?.verdict ?? '').toUpperCase()}${p?.ends_on ? ` · until ${dayText(p.ends_on)}` : ''}`
}

/** "$239 → $332 (+38.8%)". Pure. */
export function priceText(p) {
    const from = moneyText(p?.price), to = moneyText(p?.pt)
    if (!from || !to) return from ?? ''
    const g = Number.isFinite(p.gain_pct) ? ` (${p.gain_pct > 0 ? '+' : ''}${p.gain_pct}%)` : ''
    return `${from} → ${to}${g}`
}

/** "70% chance it gets there". Pure. */
export function oddsText(p) {
    const n = pctNum(p?.odds)
    return n == null ? '' : `${n}% chance it gets there`
}

const sideOf = (verdict) => (verdict === 'sell' ? 'short' : 'long')

/** A plan in one line: "Buy at about $224 or lower · stop $170 · target $332". Pure. */
export function planText(plan, verdict) {
    const side = sideOf(verdict)
    const act = side === 'short' ? 'Sell short' : 'Buy'
    const parts = [`${act} ${entryText({ kind: plan.way, price: plan.entry }, side)}`]
    if (Number.isFinite(plan.stop)) parts.push(`stop ${moneyText(plan.stop)}`)
    if (Number.isFinite(plan.target)) parts.push(`target ${moneyText(plan.target)}`)
    return parts.join(' · ')
}

/** "65% it fills · 48% it reaches the target first". Pure. */
export function planOddsText(plan) {
    const f = pctNum(plan?.fill), t = pctNum(plan?.target_first)
    return [f == null ? null : `${f}% it fills`, t == null ? null : `${t}% it reaches the target first`].filter(Boolean).join(' · ')
}

const STATE = Object.freeze({ waiting: 'Waiting for its moment', armed: 'Order working', open: 'In the trade' })
/** The plan's state in words. Pure. */
export const stateText = (s) => STATE[s] ?? ''

/** The list's title: "3 companies for today" / "Nothing for today". Pure. */
export function titleText(list) {
    const n = list?.picks?.length ?? 0
    return n ? `${n} ${n === 1 ? 'company' : 'companies'} for today` : 'Nothing for today'
}

/** Does the header button pulse: a list with picks whose day was not opened yet. Pure. */
export function isUnseen(list, seen) {
    return Boolean(list?.date && list.picks?.length && seen !== list.date)
}
