import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { ForecastViewPanel, FORECAST_PANEL_ID } from './ForecastViewPanel.jsx'
import { openPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'

// THE FORECAST VIEW (forecast-view.md §2; Roy, 2026-11-28): four tabs — Heat map · The view · Swing · Long term — with the
// explanations in The view only and no questions anywhere; an industry and a company kept simple. Under the old map's
// panel id, so a card's focus still lands on a company or an industry.

vi.mock('../../context/AuthContext.jsx', async (orig) => {
    const { authModule } = await import('../../testUtils/authStub.js')
    return authModule(await orig())
})
vi.mock('../../services/forecast/forecast.service.remote.js', () => ({
    forecastService: { getForecast: vi.fn(), getLists: vi.fn(), getIndustry: vi.fn(), getCompany: vi.fn(), writeNote: vi.fn(), getBook: vi.fn(), getHeat: vi.fn() },
}))

const w = (p_win, p_lose, call = null) => ({ p_win, p_lose, call, heat: p_win - p_lose, settled: 0 })
const VIEW = {
    run: { run_id: 'r1', as_of: '2026-11-27' },
    note: { market: 'The events lean down.', industries: 'Banks are called to win.', themes: 'No theme stands out.', can_happen: ['If the Fed hikes: banks gain.'], as_of: '2026-11-27' },
    flags: [{ kind: 'move', code: '40101010', name: 'Banks', line: 'Banks: win 40% → 70%.' }],
    market: [{ code: 'M_SPY', name: 'S&P 500', symbol: 'SPY', near: { up: 0.2, down: 0.6 }, far: null }],
    industries: [
        { code: '40101010', level: 'sub_industry', name: 'Diversified Banks', sector: '40', near: w(0.7, 0.1, 'win'), far: w(0.3, 0.3) },
        { code: '60101010', level: 'sub_industry', name: 'Mortgage REITs', sector: '60', near: w(0.05, 0.95, 'lose'), far: null },
    ],
    sectors: { 40: 'Financials', 60: 'Real Estate' },
    themes: [{ code: 'T_q', name: 'Quantum', near: w(0.4, 0.1), far: w(0.62, 0.1, 'win') }],
}
const LISTS = { swing: [{ symbol: 'JPM', name: 'JPMorgan', rating: 'buy', odds: 0.65, target_date: '2027-03-31', upside_pct: 18, timing: { verdict: 'now', why: 'a base that held' }, forecast: { window: 'near', on: 'industry', name: 'Diversified Banks', call: 'win', p_win: 0.7, p_lose: 0.1 } }], long_term: [], timing_record: null }
const INDUSTRY = {
    run: { as_of: '2026-11-27' }, row: { code: '40101010', level: 'sub_industry', name: 'Diversified Banks', near: w(0.7, 0.1, 'win'), far: w(0.3, 0.3) },
    paths: { near: [{ question: 'Does the Fed hike in January?', label: 'Hikes', helps: true, why: 'wider margins', resolve_by: '2027-01-31' }], far: [] },
    flags: [{ kind: 'move', line: 'Banks: win 40% → 70%.' }],
    companies: [{ symbol: 'JPM', name: 'JPMorgan', market_cap: 6e11, covered: true, call: { near: w(0.72, 0.1, 'win'), far: null } }, { symbol: 'BAC', name: 'Bank of America', market_cap: 3e11, covered: false, call: null }, { symbol: 'WFC', name: 'Wells Fargo', market_cap: 2e11, covered: false, call: { near: w(0.3, 0.4), far: null } }],
}
const COMPANY = {
    symbol: 'JPM', run: { as_of: '2026-11-27' }, line: 'The situation network (2026-11-27) — near, 0–6 months: the network calls JPM itself to win (72%). A forward test, untested.',
    lead: { near: { on: 'company', name: 'JPM', call: 'win', p: 0.72 }, far: null },
    odds: { near: { window: 'near', on: 'company', name: 'JPM', call: 'win', p_win: 0.72, p_lose: 0.1 }, far: { window: 'far', on: 'industry', name: 'Diversified Banks', call: null, p_win: 0.3, p_lose: 0.3 } },
    paths: { on: 'company', name: 'JPM', near: [{ question: 'Does the Fed hike in January?', label: 'Hikes', helps: true }], far: [] },
    measured: { swing: 'Leans up: over its averages.', long: null },
}
const BOOK = { asof: '2026-11-27', swing: [{ symbol: 'JPM', name: 'JPMorgan', rating: 'buy', target: 260, upside_pct: 18, origin: { source: 'desk' } }],
    long_term: [{ symbol: 'GEV', name: 'GE Vernova', rating: 'strong_buy', target: 900, upside_pct: 32, origin: { source: 'network', kind: 'company', subject: 'GEV', verdict: 'long_term', p: 0.75 } }], picks: null, record: {} }

// Heating up · Cooling down (backend heating-cooling.md §5): one mixed list per direction.
const HEAT = { date: '2026-12-08', groups_as_of: '2026-12-07', none_why: null,
    heating: [
        { dir: 'heating', rank: 1, kind: 'industry', key: '10101010', name: 'Oil & Gas Drilling', window: 'far', side: 'win', line: 'Supply worries keep lifting drillers.', move: { then: 0.45, now: 0.59, since: '2026-11-30' } },
        { dir: 'heating', rank: 1, kind: 'company', key: 'HVT', symbol: 'HVT', name: 'Haverty', horizon: 'h1', what: 'trade', verdict: 'sell', ends_on: '2027-02-28', pt: 17.5, price: 21.04, line: 'The case to sell is getting stronger: demand is weak.', move: { then: 0.3, now: 0.8, since: '2026-12-07', setup: null } },
    ],
    cooling: [] }
const flush = () => act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve() })
const panel = () => screen.getByRole('dialog')
const title = () => panel().querySelector('.detail-panel__title').textContent
const tab = (name) => fireEvent.click(within(panel()).getByRole('tab', { name }))

beforeEach(() => {
    forecastService.getForecast.mockResolvedValue(VIEW)
    forecastService.getLists.mockResolvedValue(LISTS)
    forecastService.getIndustry.mockResolvedValue(INDUSTRY)
    forecastService.getCompany.mockResolvedValue(COMPANY)
    forecastService.writeNote.mockResolvedValue({ ok: true })
    forecastService.getBook.mockResolvedValue(BOOK)
    forecastService.getHeat.mockResolvedValue(HEAT)
})
afterEach(() => { cleanup(); closePanel(); vi.clearAllMocks() })

async function open(props = {}) {
    const r = render(<ForecastViewPanel {...props} />)
    act(() => openPanel(FORECAST_PANEL_ID))
    await flush()
    return r
}

describe('ForecastViewPanel — the four tabs', () => {
    it('renders nothing until its panel opens, then reads the view and the lists; opens on the Heat map', async () => {
        render(<ForecastViewPanel />)
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(forecastService.getForecast).not.toHaveBeenCalled()
        act(() => openPanel(FORECAST_PANEL_ID))
        await flush()
        expect(title()).toBe('Analysis')
        expect(within(panel()).getAllByRole('tab').map(t => t.textContent)).toEqual(['Heat map', 'The view', 'Heating up', 'Cooling down', 'Swing', 'Long term', 'Covered'])
        expect(within(panel()).getByRole('tab', { name: 'Heat map' }).getAttribute('aria-selected')).toBe('true')
        expect(forecastService.getForecast).toHaveBeenCalledTimes(1)
        expect(forecastService.getLists).toHaveBeenCalledTimes(1)
    })

    it('Heat map: sectors by name, a call\'s letter, the colour of the lean, Far switches the window — no prose', async () => {
        await open()
        const banks = panel().querySelector('[data-code="40101010"]')
        expect(within(panel()).getByText('Financials')).toBeTruthy()
        expect(banks.className).toMatch(/fm-tile--up-3/)
        expect(within(banks).getByText('W')).toBeTruthy()
        expect(panel().querySelector('[data-code="60101010"]').className).toMatch(/fm-tile--down-4/)
        // THE PHOTOS (Roy, 2026-12-03): a tile whose code has one carries it under its heat colour; one without stays plain.
        const reits = panel().querySelector('[data-code="60101010"]')
        expect(reits.className).toMatch(/fm-tile--photo/)
        expect(reits.style.getPropertyValue('--fm-photo')).toBe('url(/heatmap/60101010.webp)')
        expect(panel().querySelector('[data-code="40101010"]').className).not.toMatch(/fm-tile--photo/)
        expect(within(panel().querySelector('[data-code="T_q"]')).queryByText('W')).toBeNull()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Far' }))
        expect(within(panel().querySelector('[data-code="T_q"]')).getByText('W')).toBeTruthy()
        expect(panel().querySelector('[data-code="60101010"]').className).toMatch(/fm-tile--none/)
        expect(within(panel()).queryByText('The events lean down.')).toBeNull()
        expect(within(panel()).queryByText('How to read it')).toBeNull()
    })

    it('Heat map: a sector scored as a whole leads its sector, marked; it opens like any tile; a crisis flag reads in words', async () => {
        forecastService.getForecast.mockResolvedValue({ ...VIEW, sector_rows: [{ code: 'S_40', gics: '40', name: 'Financials', near: w(0.1, 0.65, 'lose'), far: null }],
            flags: [{ kind: 'crisis', code: 'M_SPY', name: 'S&P 500', line: 'A 30% chance of a large fall.' }] })
        await open()
        const fin = within(panel()).getByLabelText('Financials')
        const tiles = fin.querySelectorAll('.fm-tile')
        expect(tiles[0].getAttribute('data-code')).toBe('S_40')
        expect(tiles[0].className).toMatch(/fm-tile--whole/)
        expect(within(tiles[0]).getByText('Financials as a whole')).toBeTruthy()
        expect(within(tiles[0]).getByText('L')).toBeTruthy()
        fireEvent.click(tiles[0])
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('S_40')
        fireEvent.click(within(panel()).getByRole('button', { name: '‹ Analysis' }))
        tab('The view')
        expect(within(panel()).getByText('Crisis possible')).toBeTruthy()
    })

    it('The view: what is on the table, what is moving, the market, how to read it — no questions, no window switch', async () => {
        await open()
        tab('The view')
        const p = panel()
        expect(within(p).getByText('The events lean down.')).toBeTruthy()
        expect(within(p).getByText('If the Fed hikes: banks gain.')).toBeTruthy()
        expect(within(p).getByText('Banks: win 40% → 70%.')).toBeTruthy()
        expect(p.querySelector('[data-code="M_SPY"]').textContent).toMatch(/Next 6 months: up 20% · down 60%/)
        expect(within(p).getByText(/not a price forecast/)).toBeTruthy()
        expect(within(p).getByText('How to read it')).toBeTruthy()
        expect(within(p).getByText(/not advice to buy or sell/)).toBeTruthy()
        expect(within(p).queryByText(/Does the Fed hike/)).toBeNull()
        expect(within(p).queryByRole('button', { name: 'Far' })).toBeNull()
    })

    it('Moving this week grouped by kind: a group shows five, "show all" the rest; building real first, maybe noise last', async () => {
        const b = (n, real, direction = 'up') => ({ kind: 'building', direction, target: 'industry', real, code: `B${n}`, line: `B${n} building` })
        forecastService.getForecast.mockResolvedValue({ ...VIEW,
            flags: [b(1, 'noise'), b(2, 'real'), b(3, 'real'), b(4, 'unclear'), b(5, 'real'), b(6, 'real'), b(7, 'real'), b(8, 'real', 'down'), { kind: 'move', line: 'Banks moved.' }] })
        await open()
        tab('The view')
        const p = panel()
        expect([...p.querySelectorAll('.fv-flag-group__head')].map(x => x.textContent)).toEqual(['Building up 7', 'Building down 1', 'Moving 1'])
        const up = p.querySelector('.fv-flag-group--building-up')
        expect([...up.querySelectorAll('.fv-flag__line')].map(x => x.textContent)).toEqual(['B2 building', 'B3 building', 'B5 building', 'B6 building', 'B7 building'])
        fireEvent.click(within(up).getByRole('button', { name: 'Show all 7' }))
        expect([...up.querySelectorAll('.fv-flag__line')].map(x => x.textContent).slice(5)).toEqual(['B4 building', 'B1 building'])
        expect(up.querySelector('.fv-flag--noise .fv-flag__kind').textContent).toBe('industry · maybe noise')
        expect(within(p.querySelector('.fv-flag-group--move')).queryByRole('button')).toBeNull()
    })

    it('The view: crisis, upside and heating up lead what is moving; each index shows both windows, its chance of a large move and its flag; the sectors as a whole, open one', async () => {
        forecastService.getForecast.mockResolvedValue({ ...VIEW,
            flags: [{ kind: 'move', code: '40101010', name: 'Banks', line: 'Banks: win 40% → 70%.' }, { kind: 'crisis', code: 'M_IWM', name: 'Russell 2000', window: 'near', line: 'A 69% chance of a large fall.' }],
            market: [{ code: 'M_IWM', name: 'Russell 2000', symbol: 'IWM', near: { up: 0.01, down: 0.99 }, far: { up: 0.12, down: 0.64 }, tail: { near: { up: 0, down: 0.69 }, far: { up: 0.02, down: 0.32 } },
                flags: [{ kind: 'crisis', window: 'near', p: 0.69, line: 'A 69% chance of a large fall.' }] }],
            sector_rows: [{ code: 'S_40', gics: '40', name: 'Financials', symbol: 'XLF', near: w(0.48, 0.15), far: null, tail: { near: { up: 0, down: 0 }, far: null }, flags: [] },
                { code: 'S_60', gics: '60', name: 'Real Estate', symbol: 'XLRE', near: w(0.27, 0.73), far: w(0.25, 0.7), tail: { near: { up: 0, down: 0.12 }, far: { up: 0.16, down: 0.53 } }, flags: [{ kind: 'crisis', window: 'far', line: 'Real Estate: 53%.' }] }] })
        await open()
        tab('The view')
        const p = panel()
        const heads = [...p.querySelectorAll('.fv-flag-group__head')].map(x => x.textContent)
        expect(heads).toEqual(['Crisis possible 1', 'Moving 1'])
        const iwm = p.querySelector('[data-code="M_IWM"]')
        expect(iwm.textContent).toMatch(/Next 6 months: up 1% · down 99% · large fall 69%/)
        expect(iwm.textContent).toMatch(/6–24 months: up 12% · down 64% · large fall 32% · large rise 2%/)
        expect(within(iwm).getByText('Crisis possible')).toBeTruthy()
        expect(within(iwm).getByText('A 69% chance of a large fall.')).toBeTruthy()
        const sectors = within(p).getByText('Sectors as a whole').closest('section') ?? p
        const order = [...sectors.querySelectorAll('.fv-index')].map(x => x.getAttribute('data-code'))
        expect(order.slice(0, 2)).toEqual(['S_60', 'S_40'])                                          // the flagged one first
        expect(within(sectors.querySelector('[data-code="S_60"]')).getByText('Crisis possible · 6–24 months')).toBeTruthy()
        fireEvent.click(sectors.querySelector('[data-code="S_60"]'))
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('S_60')
    })

    it('The view: a sector card shows the numbers and colour its heat-map tile shows (the lean of the open questions), never the all-paths odds', async () => {
        const near = { p_win: 0.38, p_lose: 0, call: null, heat: -0.4, settled: 0.38, lean: { p_win: 0, p_lose: 0.4 } }
        forecastService.getForecast.mockResolvedValue({ ...VIEW, sector_rows: [{ code: 'S_10', gics: '10', name: 'Energy', symbol: 'XLE', near, far: null, tail: { near: null, far: null }, flags: [] }] })
        await open()
        tab('The view')
        const card = panel().querySelector('.fv-index[data-code="S_10"]')
        expect(card.textContent).toMatch(/Next 6 months: up 0% · down 40%/)
        tab('Heat map')
        const tile = panel().querySelector('.fm-tile[data-code="S_10"]')
        expect(card.className.split(' ').find(c => c.startsWith('fm-tile--'))).toBe(tile.className.split(' ').find(c => /^fm-tile--(up|down|none)/.test(c)))
    })

    it('The view as storylines: the headline, each thread (story, how it could go, watch), its names open the company, its tags the industry; companies in focus', async () => {
        const STORY = { headline: 'A hot economy meets a hiking Fed.', market: '', as_of: '2026-11-28',
            storylines: [{ title: 'The Fed isn’t done', story: 'Inflation is rising.', could_go: ['If it hikes again, banks gain.'], watch: 'Dec 9 FOMC.',
                touches: [{ code: '40101010', name: 'Diversified Banks' }], names: [{ symbol: 'JPM', line: 'its Q4 NII decides the call' }] }],
            companies: [{ symbol: 'BAC', line: 'Called to lose: its Q4 deposits decide it.' }] }
        forecastService.getForecast.mockResolvedValue({ ...VIEW, note: STORY })
        await open()
        tab('The view')
        const p = panel()
        expect(within(p).getByText('A hot economy meets a hiking Fed.')).toBeTruthy()
        expect(within(p).getByRole('heading', { name: 'The Fed isn’t done' })).toBeTruthy()
        expect(within(p).getByText('If it hikes again, banks gain.')).toBeTruthy()
        expect(within(p).getByText('Dec 9 FOMC.')).toBeTruthy()
        expect(within(p).getByText('Called to lose: its Q4 deposits decide it.')).toBeTruthy()
        expect(within(p).queryByText('The events lean down.')).toBeNull()
        fireEvent.click(within(p).getByRole('button', { name: 'JPM' }))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('JPM')
        cleanup(); closePanel()
        await open()
        tab('The view')
        fireEvent.click(within(panel()).getByRole('button', { name: 'Diversified Banks' }))
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('40101010')
    })

    it('Covered: every live coverage of both books, its rating and upside; a row opens the company, whose Build hands the book to Mentor', async () => {
        const onBuild = vi.fn()
        await open({ onBuild })
        expect(forecastService.getBook).not.toHaveBeenCalled()
        tab('Covered')
        await flush()
        await flush()
        // The one company table (Roy, 2026-12-08): Company · The trade · Upside / downside, no prices.
        const list = within(panel()).getByRole('table', { name: 'Covered companies' })
        expect(within(list).getAllByRole('columnheader').map(h => h.textContent)).toEqual(['Company', 'The trade', 'Upside / downside'])
        expect(within(list).getByText('JPMorgan')).toBeTruthy()
        expect(within(list).getByText('Strong buy')).toBeTruthy()
        expect(within(list).getByText('Long term')).toBeTruthy()
        expect(within(list).getByText('+32%')).toBeTruthy()
        expect(list.textContent).not.toMatch(/\$/)
        fireEvent.click(within(list).getByText('GE Vernova'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('GEV')
        expect(title()).toBe('GEV')
        fireEvent.click(within(panel()).getByRole('button', { name: 'Build a long term setup' }))
        expect(onBuild).toHaveBeenCalledTimes(1)
        expect(onBuild.mock.calls[0][0]).toMatchObject({ ticker: 'GEV', direction: 'long', book: { column: 'long_term' } })
        expect(screen.queryByRole('dialog')).toBeNull()   // the hand-off closed the panel for the chat
    })

    it("The view: Asked by users — an event's likeliest answers and date, a company that opens its page", async () => {
        forecastService.getForecast.mockResolvedValue({ ...VIEW, asked: [
            { kind: 'company', symbol: 'RKLB', name: 'Rocket Lab', on: '2026-11-29', near: w(0.7, 0.1, 'win') },
            { kind: 'event', question: 'Does the US enter a recession in 2027?', resolve_by: '2027-12-31', on: '2026-11-28', answers: [{ label: 'No', p: 0.83 }, { label: 'Yes', p: 0.17 }] },
        ] })
        await open()
        tab('The view')
        const strip = within(panel()).getByRole('list', { name: 'Asked by users' })
        expect(within(strip).getByText('Does the US enter a recession in 2027?')).toBeTruthy()
        expect(within(strip).getByText(/No 83% · Yes 17% \(decided by 2027-12-31\)/)).toBeTruthy()
        expect(within(strip).getByText(/Rocket Lab — the house's own read: called to win, 70%/)).toBeTruthy()
        fireEvent.click(within(strip).getByRole('button', { name: 'RKLB' }))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('RKLB')
    })

    it('Swing and Long term: the names with the upside and the timing; an empty list says so', async () => {
        await open()
        tab('Swing')
        const t = within(panel()).getByRole('table', { name: 'Swing' })
        expect(within(t).getByText('JPMorgan')).toBeTruthy()
        expect(within(t).getByText('Buy to Mar 31, 2027')).toBeTruthy()
        expect(within(t).getByText('65% odds')).toBeTruthy()
        expect(within(t).getByText('+18%')).toBeTruthy()
        expect(within(t).getByText('Now')).toBeTruthy()
        tab('Long term')
        expect(within(panel()).getByText('Nothing on this list right now.')).toBeTruthy()
    })

    it('before the first run it says so; a failed read offers a retry', async () => {
        forecastService.getForecast.mockResolvedValueOnce({ run: null })
        await open()
        expect(within(panel()).getByText('No forecast yet.')).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getForecast.mockRejectedValueOnce(new Error('down'))
        await open()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Try again' }))
        await flush()
        expect(panel().querySelector('[data-code="40101010"]')).toBeTruthy()
    })

    it('the admin writes the note from The view; the view is read again after', async () => {
        await open()
        expect(within(panel()).queryByRole('button', { name: 'Write the note' })).toBeNull()
        tab('The view')
        fireEvent.click(within(panel()).getByRole('button', { name: 'Write the note' }))
        await flush()
        expect(forecastService.writeNote).toHaveBeenCalledTimes(1)
        expect(forecastService.getForecast).toHaveBeenCalledTimes(2)
    })

    it('the lists are their own read: the map shows while they load, and a failed list offers a retry', async () => {
        let done
        forecastService.getLists.mockReturnValueOnce(new Promise(r => { done = r }))
        await open()
        expect(panel().querySelector('[data-code="40101010"]')).toBeTruthy()
        tab('Swing')
        expect(within(panel()).getByText('Loading the list…')).toBeTruthy()
        await act(async () => { done(LISTS) })
        expect(within(panel()).getByText('JPMorgan')).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getLists.mockRejectedValueOnce(new Error('slow'))
        await open()
        tab('Long term')
        expect(within(panel()).getByText(/Couldn’t load the list/)).toBeTruthy()
    })
})

describe('ForecastViewPanel — an industry and a company', () => {
    it('a tile opens its industry: the calls and its companies — no questions; back to the view', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('40101010')
        expect(title()).toBe('Diversified Banks')
        const p = panel()
        // Roy, 2026-12-08: the two lines, the story, then the companies' table.
        expect(within(p).getByText('Near term: win 70%, lose 10%')).toBeTruthy()
        expect(within(p).getByText('Long term: win 30%, lose 30%')).toBeTruthy()
        expect(within(p).getByText(/Its story comes with the network’s next weekly read/)).toBeTruthy()
        await flush()
        const t = within(p).getByRole('table', { name: 'Companies' })
        expect(within(t).getAllByRole('row')).toHaveLength(4)
        expect(within(t).getAllByText('No trade')).toHaveLength(2)
        fireEvent.click(within(p).getByRole('button', { name: '‹ Analysis' }))
        expect(title()).toBe('Analysis')
    })

    it('a company opens its story — the forecast, the list\'s timing, how it moves; back to its industry at once', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        fireEvent.click(within(panel()).getByText('JPMorgan').closest('button'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('JPM')
        expect(title()).toBe('JPM')
        const p = panel()
        expect(within(p).getByText('Near term: win 72%, lose 10%')).toBeTruthy()
        expect(within(p).getByText('Long term: win 30%, lose 30%')).toBeTruthy()
        expect(within(p).getByText('On the Swing list')).toBeTruthy()
        expect(within(p).getByText(/^Now\. a base that held/)).toBeTruthy()
        expect(within(p).getByText('Leans up: over its averages.')).toBeTruthy()
        expect(within(p).queryByText(/situation network|Does the Fed hike/)).toBeNull()
        fireEvent.click(within(p).getByRole('button', { name: '‹ Diversified Banks' }))
        expect(title()).toBe('Diversified Banks')
        expect(forecastService.getIndustry).toHaveBeenCalledTimes(1)
    })

    it("a company's STORY (Roy, 2026-12-03): the week's paragraph, what could lift it and sink it with chance, size, timing, why — and its open questions", async () => {
        const up = { node_id: 'm1', question: 'Does the US fund a quantum program above $2B?', answer: 'Yes', p: 0.4, size: 'large', window: 'far', why: 'federal money flows to small quantum firms', watch: null, decided_by: '2027-06-30', under: null, source: 'network' }
        const down = { node_id: 'c2', question: 'Does QUBT raise equity above $100M?', answer: 'Yes', p: 0.3, size: 'medium', window: 'near', why: 'dilution', watch: 'an S-3 filing', decided_by: '2027-06-30', under: 'if "Does the US fund a quantum program above $2B?" → No', source: 'company' }
        const story = { text: 'QUBT is a small quantum firm.', written_on: '2026-12-01', about: [{ part: 'co:QUBT', exposure: 'its own story' }], up: [up], down: [down],
            questions: [{ node_id: 'c2', question: 'Does QUBT raise equity above $100M?', decided_by: '2027-06-30', options: [{ label: 'Yes', p: 0.3 }, { label: 'No', p: 0.7 }] }] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story })
        await open({ focus: { symbol: 'qubt' } })
        const p = panel()
        expect(within(p).getByText('The story')).toBeTruthy()
        expect(within(p).getByText('QUBT is a small quantum firm.')).toBeTruthy()
        expect(within(p).getByText('How the network reads it: its own story')).toBeTruthy()
        expect(within(p).getByText('What could lift it')).toBeTruthy()
        expect(within(p).getByText('40% likely · a large move · 6–24 months out · decided by 2027-06-30')).toBeTruthy()
        expect(within(p).getByText(/federal money flows to small quantum firms/)).toBeTruthy()
        expect(within(p).getByText('What could sink it')).toBeTruthy()
        expect(within(p).getByText(/\(if "Does the US fund a quantum program above \$2B\?" → No\)/)).toBeTruthy()
        expect(within(p).getByText('Watch: an S-3 filing')).toBeTruthy()
        // No questions (Roy, 2026-12-08).
        expect(within(p).queryByText('The open questions')).toBeNull()
        expect(within(p).queryByText('Yes 30% · No 70% · decided by 2027-06-30')).toBeNull()
    })

    it("the company page's order (Roy, 2026-12-08): the bottom line · his odds · the story · the odds chart · the trade · the setup · lift / sink", async () => {
        const story = { text: 'QUBT is a small quantum firm.', written_on: '2026-12-01', about: [], questions: [],
            up: [{ node_id: 'm1', question: 'Q up?', answer: 'Yes', p: 0.4, size: 'large', window: 'far', why: 'lift', decided_by: '2027-06-30' }], down: [] }
        const trade = { has_trade: true, why: 'A buy.', made_at: '2026-12-07T10:00:00Z', horizons: [{ key: 'h1', ends_on: '2027-03-01', verdict: 'buy', pt: 12, implied_pct: 20,
            scenarios: [{ key: 'u', label: 'Up', direction: 'up', p: 0.6, price: 14 }, { key: 'd', label: 'Down', direction: 'down', p: 0.4, price: 8 }] }] }
        const odds_path = { near: [{ on: '2026-12-01', p_win: 0.5, p_lose: 0.3 }, { on: '2026-12-07', p_win: 0.6, p_lose: 0.2 }], far: [] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story, trade, setups: null, odds_path })
        await open({ focus: { symbol: 'qubt' } })
        const text = panel().textContent
        const at = (s) => { const i = text.indexOf(s); expect(i, s).toBeGreaterThanOrEqual(0); return i }
        const order = [at('Buy — but wait for an entry.'), at('Until Mar 1, 2027: rise 60%, fall 40%'), at('QUBT is a small quantum firm.'), at('The odds day by day'), at('The house’s trade'), at('The setup'), at('What could lift it')]
        // His odds are the one result up top: the network's lines are not shown beside them.
        expect(text.includes('Near term: win')).toBe(false)
        expect([...order].sort((a, b) => a - b)).toEqual(order)
        // Two small charts: near term (win minus lose) and long term (none on record here).
        expect(within(panel()).getByRole('img', { name: /^Near term: the odds to win minus the odds to lose, Dec 1 to Dec 7\. On Dec 7: win 60%, lose 20%\.$/ })).toBeTruthy()
        expect(within(panel()).getByText('Long term')).toBeTruthy()
        expect(within(panel()).getByText('No odds on record yet.')).toBeTruthy()
        expect(within(panel()).getByText('No setup on it yet.')).toBeTruthy()
    })

    it("a company's story with no written text yet (a new part): said, the lists still show, an empty side said plainly", async () => {
        const story = { text: null, written_on: null, about: [], up: [], questions: [],
            down: [{ node_id: 'c2', question: 'Does QUBT raise equity above $100M?', answer: 'Yes', p: 0.3, size: 'medium', window: 'near', why: 'dilution', decided_by: '2027-06-30' }] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story })
        await open({ focus: { symbol: 'qubt' } })
        expect(within(panel()).getByText(/The written story comes with the network’s next weekly read of QUBT/)).toBeTruthy()
        expect(within(panel()).getByText('Nothing the network asks would lift QUBT yet.')).toBeTruthy()
        expect(within(panel()).getByText('30% likely · a medium move · within 6 months · decided by 2027-06-30')).toBeTruthy()
    })

    // (The old coverage's thesis showed here until it ended, 2026-12-05 — prometheus-company-layer.md §11.)
    it('a card\'s focus opens straight on a company; with no forecast on it that is said, and no old thesis', async () => {
        forecastService.getCompany.mockRejectedValueOnce(new Error('404'))
        await open({ focus: { symbol: 'jpm' } })
        expect(title()).toBe('JPM')
        expect(within(panel()).getByText(/No forecast on it/)).toBeTruthy()
        expect(within(panel()).queryByText('The analyst')).toBeNull()
    })

    // Prometheus as the company layer (backend prometheus-company-layer.md §9.6): the read carries `trade`.
    const TRADE = { id: 'trd_1', symbol: 'JPM', made_at: '2026-12-04T10:00:00Z', by: 'prometheus', has_trade: true, why: 'Rates hold up its lending margin.', story: 'JPM lends money.',
        horizons: [{ ends_on: '2027-03-01', verdict: 'buy', conviction: 'medium', pt: 260, implied_pct: 18.2, decided_by: 'its January results', breaks: 'Lending margins shrink.',
            scenarios: [{ key: 'a', label: 'If lending stays strong, shares could rise', direction: 'up', p: 0.6, price: 280 }, { key: 'b', label: 'If not, they could fall', direction: 'down', p: 0.4, price: 200 }] }] }

    it("the house's trade in the analyst's place: what we would do, the ways it could go with their chance, what proves it wrong — the old coverage not shown", async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: TRADE, story: { text: 'JPM lends money.', written_on: '2026-12-04', by: 'prometheus', up: [], down: [], questions: [] } })
        await open({ focus: { symbol: 'JPM' } })
        const p = panel()
        expect(within(p).getByText('The house’s trade')).toBeTruthy()
        expect(within(p).getByText(/Until Mar 1, 2027 — we would buy\. We see the price at about \$260 \(up 18% from today\)\./)).toBeTruthy()
        expect(within(p).getByText('If lending stays strong, shares could rise — likely (about 60%), about $280')).toBeTruthy()
        expect(within(p).getByText('What would prove it wrong: Lending margins shrink.')).toBeTruthy()
        expect(within(p).getByText('Written 2026-12-04 by the house’s analyst.')).toBeTruthy()
        expect(within(p).queryByText('The analyst')).toBeNull()
    })

    it('with the layer and no trade yet: said plainly, no old thesis', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: null })
        await open({ focus: { symbol: 'JPM' } })
        expect(within(panel()).getByText(/No trade on it yet/)).toBeTruthy()
    })

    it('a trade that could not be READ is said as one — never "has not looked" (CR 2026-12-04)', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: null, trade_unread: true })
        await open({ focus: { symbol: 'JPM' } })
        expect(within(panel()).getByText(/could not be read just now/)).toBeTruthy()
        expect(within(panel()).queryByText(/has not looked/)).toBeNull()
    })

    it('a tile shows the numbers its colour is made of (the open questions), not the whole score', async () => {
        forecastService.getForecast.mockResolvedValueOnce({ ...VIEW, industries: [{ ...VIEW.industries[0], near: { ...w(0.38, 0, null), heat: -0.2, lean: { p_win: 0, p_lose: 0.2 } } }] })
        await open()
        const tile = panel().querySelector('[data-code="40101010"]')
        expect(within(tile).getByText('0% / 20%')).toBeTruthy()
        expect(tile.className).toMatch(/fm-tile--down/)
    })

    it('a list row opens the company', async () => {
        await open()
        tab('Swing')
        fireEvent.click(within(panel()).getByText('JPMorgan').closest('button'))
        await flush()
        expect(title()).toBe('JPM')
    })
})

describe('ForecastViewPanel — Heating up · Cooling down', () => {
    it('a mixed list: groups and companies, the base row, what moved, the line; a row opens its page', async () => {
        await open()
        expect(forecastService.getHeat).toHaveBeenCalledTimes(1)
        tab('Heating up')
        const list = within(panel()).getByRole('list', { name: 'Heating up' })
        const rows = within(list).getAllByRole('button')
        expect(rows).toHaveLength(2)
        expect(rows[0].textContent).toContain('Oil & Gas Drilling')
        expect(rows[0].textContent).toContain('To win · 6–24 months')
        expect(rows[0].textContent).toContain('odds 45% → 59% since Nov 30')
        expect(rows[1].textContent).toContain('SELL to Feb 28 · $21.04 → $17.50')
        expect(rows[1].textContent).toContain('odds 30% → 80% since Dec 7')
        expect(rows[1].textContent).toContain('The case to sell is getting stronger')
        fireEvent.click(rows[1])
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('HVT')
    })

    it('a group row opens its industry page; an empty direction says so', async () => {
        await open()
        tab('Cooling down')
        expect(within(panel()).getByText('Nothing is cooling down today.')).toBeTruthy()
        tab('Heating up')
        fireEvent.click(within(within(panel()).getByRole('list', { name: 'Heating up' })).getAllByRole('button')[0])
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('10101010')
    })

    it('not judged yet; a failed read offers a retry', async () => {
        forecastService.getHeat.mockResolvedValueOnce({ date: null, heating: [], cooling: [], none_why: null })
        await open()
        tab('Heating up')
        expect(within(panel()).getByText(/Not judged yet/)).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getHeat.mockRejectedValueOnce(new Error('down'))
        await open()
        tab('Heating up')
        expect(within(panel()).getByText(/Couldn’t load heating up/)).toBeTruthy()
    })
})

describe('ForecastViewPanel — the company table and a group\'s story (Roy, 2026-12-08)', () => {
    it('an industry: its written story with lift / sink, its companies with the house\'s trade; each header sorts, again reverses', async () => {
        const up = { node_id: 'n1', question: 'Does the Fed hike in January?', answer: 'Hikes', p: 0.4, size: 'medium', window: 'near', why: 'wider margins', watch: null, decided_by: '2027-01-31', under: null, source: 'network' }
        forecastService.getIndustry.mockResolvedValueOnce({ ...INDUSTRY, story: { text: 'Banks lean to win.', written_on: '2026-12-07', up: [up], down: [], questions: [] },
            odds_path: { near: [{ on: '2026-12-01', p_win: 0.5, p_lose: 0.3 }, { on: '2026-12-07', p_win: 0.6, p_lose: 0.2 }], far: [{ on: '2026-12-07', p_win: 0.3, p_lose: 0.5 }] } })
        forecastService.getBook.mockResolvedValue({ ...BOOK, swing: [{ ...BOOK.swing[0], odds: 0.65, target_date: '2027-03-31' }],
            long_term: [{ symbol: 'WFC', name: 'Wells Fargo', rating: 'sell', odds: 0.55, target_date: '2027-09-30', upside_pct: -12 }] })
        await open({ focus: { code: '40101010' } })
        await flush()
        const p = panel()
        expect(within(p).getByText('Banks lean to win.')).toBeTruthy()
        expect(within(p).getByText('What could lift it')).toBeTruthy()
        // The odds charts, as a company page's: the story · the charts · lift / sink.
        expect(within(p).getByRole('img', { name: /^Near term: .* Dec 1 to Dec 7\. On Dec 7: win 60%, lose 20%\.$/ })).toBeTruthy()
        expect(within(p).getByRole('img', { name: /^Long term: .*On Dec 7: win 30%, lose 50%\.$/ })).toBeTruthy()
        const text = p.textContent
        expect(text.indexOf('Banks lean to win.')).toBeLessThan(text.indexOf('The odds day by day'))
        expect(text.indexOf('The odds day by day')).toBeLessThan(text.indexOf('What could lift it'))
        const t = within(p).getByRole('table', { name: 'Companies' })
        const syms = () => within(t).getAllByRole('row').slice(1).map(r => r.querySelector('.co-table__sym').textContent)
        expect(syms()).toEqual(['JPM', 'BAC', 'WFC'])
        expect(within(t).getByText('Buy to Mar 31, 2027')).toBeTruthy()
        expect(within(t).getByText('−12%')).toBeTruthy()
        fireEvent.click(within(t).getByRole('button', { name: /Upside/ }))
        expect(syms()).toEqual(['JPM', 'WFC', 'BAC'])
        fireEvent.click(within(t).getByRole('button', { name: /Upside/ }))
        expect(syms()).toEqual(['WFC', 'JPM', 'BAC'], 'reversed; no trade stays last')
        fireEvent.click(within(t).getByRole('button', { name: /Company/ }))
        expect(syms()).toEqual(['BAC', 'JPM', 'WFC'])
        expect(within(t).getByRole('columnheader', { name: /Company/ }).getAttribute('aria-sort')).toBe('ascending')
        fireEvent.click(within(t).getByText('Wells Fargo'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('WFC')
    })
})
