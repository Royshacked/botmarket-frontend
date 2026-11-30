import { httpService } from '../http.service.js'

// Client for the FORECAST VIEW (botmarket-backend api/forecast; docs/design/forecast-view.md §2): the situation network's
// results, read-only, for every signed-in user. The reads THROW on failure — the panel says "couldn't load" rather than
// show an empty forecast.

const BASE = 'api/forecast'

export const forecastService = { getForecast, getLists, getIndustry, getCompany, writeNote, getBook }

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

/**
 * THE HOUSE'S WHOLE BOOK (botmarket-backend houseBook.service) — the Covered tab: live coverage split by its target's
 * horizon → `{ asof, swing: [row], long_term: [row], picks, record }`. Each row: price (the last close), rating, target,
 * upside, horizon and target date, the move since the target was set and against SPY, `state` and `origin`.
 */
async function getBook() {
    const data = await httpService.get(`${BASE}/book`)
    return { asof: data?.asof ?? null, swing: data?.swing ?? [], long_term: data?.long_term ?? [], picks: data?.picks ?? null, record: data?.record ?? {} }
}

// getEcho / getEchoEvent (/api/forecast/echo — the Event driven tab) went with Echo, 2026-11-30.
