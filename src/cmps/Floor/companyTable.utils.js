// THE COMPANY TABLE (Roy, 2026-12-08: "change everywhere") — every list of companies in the Analysis department in one shape:
// Company · The trade · Upside / downside, a sticky header, every column sortable. No prices: the upside is a percent (the
// prices are on the company's page). Pure helpers; the table is CompanyTable.jsx.

import { pageRow } from './book.utils.js'

const DAY_FMT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const dayText = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d ?? '')) ? DAY_FMT.format(new Date(`${String(d).slice(0, 10)}T12:00:00Z`)) : null)
const RATING = Object.freeze({ strong_buy: 'Strong buy', buy: 'Buy', hold: 'Hold', sell: 'Sell', strong_sell: 'Strong sell' })

/** A book row → the table's row `{ key, symbol, name, trade: { rating, text, odds, sort }, upside_pct, timing }`. Pure. */
export function tableRow(r, { key = null, name = null } = {}) {
    const rating = r?.rating ?? null
    const words = rating ? (RATING[rating] ?? String(rating).replace('_', ' ')) : null
    const until = dayText(r?.target_date)
    const odds = Number.isFinite(r?.odds) ? r.odds : null
    return {
        key: key ?? `${r?.book ?? ''}:${r?.symbol}`, symbol: r?.symbol, name: name ?? r?.name ?? r?.industry ?? null,
        trade: words ? { rating, text: [words, until ? `to ${until}` : null].filter(Boolean).join(' '), odds, book: r?.book ?? null } : null,
        upside_pct: Number.isFinite(r?.upside_pct) ? r.upside_pct : null, timing: r?.timing ?? null,
    }
}

/**
 * An industry's / theme's companies with the house's trade where it has one (its main row in the book, pageRow), the rest
 * with none → table rows. `book` the whole book (coveredRows' rows). Pure.
 */
export function companiesTable(companies, bookRows = []) {
    const by = new Map()
    for (const r of bookRows ?? []) { if (!by.has(r.symbol)) by.set(r.symbol, []); by.get(r.symbol).push(r) }
    return (companies ?? []).map(c => {
        const main = pageRow(by.get(c.symbol) ?? [])
        return main ? tableRow(main, { key: c.symbol, name: c.name }) : { key: c.symbol, symbol: c.symbol, name: c.name ?? null, trade: null, upside_pct: null, timing: null }
    })
}

/** "+18%" / "−12%", or ''. Pure. */
export const upsideCell = (p) => (Number.isFinite(p) ? `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(0)}%` : '')

const SIDE = Object.freeze({ strong_buy: 2, buy: 1, hold: 0, sell: -1, strong_sell: -2 })
/** The sort value of a column; null sorts last either way. Pure. */
export function sortValue(row, col) {
    if (col === 'company') return row.symbol ?? null
    if (col === 'trade') return row.trade ? (SIDE[row.trade.rating] ?? 0) * 10 + (row.trade.odds ?? 0) : null
    return row.upside_pct
}

/** Rows sorted by `{ col, dir }` (dir 1 up, -1 down), nulls last, stable. `null` sort keeps their order. Pure. */
export function sortRows(rows, sort) {
    if (!sort) return rows
    const { col, dir } = sort
    return rows.map((r, i) => ({ r, i })).sort((a, b) => {
        const x = sortValue(a.r, col), y = sortValue(b.r, col)
        if (x == null && y == null) return a.i - b.i
        if (x == null) return 1
        if (y == null) return -1
        const c = typeof x === 'string' ? x.localeCompare(y) : x - y
        return c ? c * dir : a.i - b.i
    }).map(x => x.r)
}
