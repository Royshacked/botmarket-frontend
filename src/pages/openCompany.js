// An old coverage card's "Open company" (the old coverage ended 2026-12-05, prometheus-company-layer.md §11) → where
// it lands, on the Floor: the company in the Forecast view, or the view itself when the card names no stock. Pure — MainPage owns
// the setters. A fresh object each call, so a second press re-opens a desk closed in between.
export function openCompanyRequest(symbol) {
    const sym = String(symbol ?? '').trim().toUpperCase()
    return { key: 'forecasts', ...(sym ? { symbol: sym } : {}) }
}
