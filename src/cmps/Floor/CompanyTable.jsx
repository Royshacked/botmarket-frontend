import { useState } from 'react'
import PropTypes from 'prop-types'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { OwnedBadge } from '../OwnedBadge/OwnedBadge.jsx'
import { pct } from './forecastView.utils.js'
import { bookTiming } from './book.utils.js'
import { sortRows, upsideCell } from './companyTable.utils.js'

// THE COMPANY TABLE (Roy, 2026-12-08): Company · The trade · Upside / downside — the header sticky, each column sortable
// (a click sorts it, again reverses it), no prices (the company's page has them). A row opens the company.

export const COLUMNS = Object.freeze([
    { key: 'company', label: 'Company', first: 1 },
    { key: 'trade', label: 'The trade', first: -1 },
    { key: 'upside', label: 'Upside / downside', first: -1 },
])

export function CompanyTable({ rows, label, onPick, showBook = false }) {
    const [sort, setSort] = useState(null)
    const shown = sortRows(rows, sort)
    const by = (col) => setSort(s => (s?.col === col.key ? { col: col.key, dir: -s.dir } : { col: col.key, dir: col.first }))
    return (
        <table className="co-table" aria-label={label}>
            <thead>
                <tr>
                    {COLUMNS.map(col => {
                        const on = sort?.col === col.key
                        return (
                            <th key={col.key} scope="col" className={`co-table__th co-table__th--${col.key}`} aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
                                <button type="button" className="co-table__sort" onClick={() => by(col)}>
                                    {col.label}<span className="co-table__arrow" aria-hidden="true">{on ? (sort.dir === 1 ? '▲' : '▼') : ''}</span>
                                </button>
                            </th>
                        )
                    })}
                </tr>
            </thead>
            <tbody>
                {shown.map(r => {
                    const t = bookTiming(r)
                    return (
                        <tr key={r.key} className="co-table__row" onClick={() => onPick(r.symbol)}>
                            <td className="co-table__co">
                                <button type="button" className="co-table__open" onClick={(e) => { e.stopPropagation(); onPick(r.symbol) }} title="Open">
                                    <CompanyLogo symbol={r.symbol} size={36} />
                                    <span className="co-table__sym">{r.symbol}</span>
                                    <span className="co-table__name">{r.name ?? ''}</span>
                                </button>
                                <OwnedBadge symbol={r.symbol} />
                            </td>
                            <td className="co-table__trade">
                                {r.trade
                                    ? <>
                                        <span className={`co-table__verdict co-table__verdict--${/sell/.test(r.trade.rating) ? 'sell' : /buy/.test(r.trade.rating) ? 'buy' : 'hold'}`}>{r.trade.text}</span>
                                        {r.trade.odds != null && <span className="co-table__odds" title="The chance the house gives the trade">{pct(r.trade.odds)} odds</span>}
                                        {showBook && r.trade.book && <span className="co-table__book">{r.trade.book === 'swing' ? 'Swing' : 'Long term'}</span>}
                                        {t && <span className={t.cls} title={t.title}>{t.text}</span>}
                                    </>
                                    : <span className="co-table__none">No trade</span>}
                            </td>
                            <td className={`co-table__up${r.upside_pct < 0 ? ' co-table__up--down' : ''}`}>{upsideCell(r.upside_pct)}</td>
                        </tr>
                    )
                })}
            </tbody>
        </table>
    )
}
CompanyTable.propTypes = {
    rows: PropTypes.arrayOf(PropTypes.shape({ key: PropTypes.string.isRequired, symbol: PropTypes.string.isRequired })).isRequired,
    label: PropTypes.string.isRequired,
    onPick: PropTypes.func.isRequired,
    // The Covered list mixes both books: say which.
    showBook: PropTypes.bool,
}
