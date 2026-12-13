import { httpService } from '../http.service.js'

// Client for the FORECAST VIEW (botmarket-backend api/forecast; docs/design/forecast-view.md §2): the situation network's
// results, read-only, for every signed-in user. The reads THROW on failure — the panel says "couldn't load" rather than
// show an empty forecast.

const BASE = 'api/forecast'

export const forecastService = { getForecast, getLists, getIndustry, getCompany, writeNote, getBook, getToday, markTodaySeen, getHeat, getNetwork, getEntity, getList }

// ── THE NEW NETWORK (backend services/network/view.js — network-ui.md, 2026-12-13) ──

/** The heat map's rows, coloured by `window` (near | far) → `{ week, window, sectors, industries, themes }`; each row
 *  `{ code, name, kind, sector, near, far, heat }`, each window `{ from, to, p_win, p_lose, heat, call }` or null (not clear). */
async function getNetwork(window = 'near') {
    return httpService.get(`${BASE}/network`, { window })
}

/** One entity's page → `{ code, name, kind, week, parents, now, near, far, path, decided, movers, companies }` (`path`: its
 *  near and far week by week — the charts). */
async function getEntity(code) {
    return httpService.get(`${BASE}/network/${encodeURIComponent(code)}`)
}

/** THE ONE LIST: the house's live trades on its gated verdicts, a row a horizon (`fill`: the horizon's length over two years). */
async function getList() {
    const data = await httpService.get(`${BASE}/list`)
    return data?.rows ?? []
}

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

/**
 * TODAY'S LIST (botmarket-backend services/today; docs/design/today-list.md §5) — the companies worth a look today →
 * `{ date, made_at, none_why, picks: [{ rank, symbol, name, line, verdict, ends_on, price, pt, gain_pct, odds, plans }] }`
 * (`date: null` before the first list).
 */
/** Heating up · Cooling down (heating-cooling.md §5) → `{ date, made_at, groups_as_of, heating, cooling, none_why }`. */
async function getHeat() {
    const data = await httpService.get(`${BASE}/heat`)
    return { date: data?.date ?? null, made_at: data?.made_at ?? null, groups_as_of: data?.groups_as_of ?? null,
        heating: data?.heating ?? [], cooling: data?.cooling ?? [], none_why: data?.none_why ?? null }
}

async function getToday() {
    const data = await httpService.get(`${BASE}/today`)
    return { date: data?.date ?? null, made_at: data?.made_at ?? null, none_why: data?.none_why ?? null, picks: data?.picks ?? [], seen: data?.seen === true }
}

/** This user opened the day's list `date` — kept on the account, so every device stops pulsing. */
async function markTodaySeen(date) {
    return httpService.post(`${BASE}/today/seen`, { date })
}

// getEcho / getEchoEvent (/api/forecast/echo — the Event driven tab) went with Echo, 2026-11-30.
