import { httpService } from '../http.service.js'

// Client for the FORECAST VIEW (botmarket-backend api/forecast; docs/design/forecast-view.md §2): the situation network's
// results, read-only, for every signed-in user. The reads THROW on failure — the panel says "couldn't load" rather than
// show an empty forecast.

const BASE = 'api/forecast'

export const forecastService = { getForecast, getLists, getIndustry, getCompany, writeNote }

/** The whole view → `{ run, note, flags, market, industries, sectors, themes, questions }`. */
async function getForecast() {
    return httpService.get(BASE)
}

/** The house's Swing / Long term lists with the timing read → `{ swing, long_term, timing_record }` (its own, slower read). */
async function getLists() {
    return httpService.get(`${BASE}/lists`)
}

/** One industry or theme → `{ run, row, paths: { near, far }, flags, companies }`. */
async function getIndustry(code) {
    return httpService.get(`${BASE}/industries/${encodeURIComponent(code)}`)
}

/** One company's story → `{ symbol, run, view, line, lead, paths, measured }`. */
async function getCompany(symbol) {
    return httpService.get(`${BASE}/companies/${encodeURIComponent(symbol)}`)
}

/** The admin writes the latest run's note now → `{ ok, note }`. */
async function writeNote() {
    return httpService.post(`${BASE}/note`, {})
}
