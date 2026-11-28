import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { ForecastViewPanel, FORECAST_PANEL_ID } from './ForecastViewPanel.jsx'
import { openPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'

// THE FORECAST VIEW (forecast-view.md §2; Roy, 2026-11-28): the network's results for every user, read-only — the view,
// an industry, a company — under the old map's panel id, so a card's focus still lands on a company or an industry.

vi.mock('../../context/AuthContext.jsx', async (orig) => {
    const { authModule } = await import('../../testUtils/authStub.js')
    return authModule(await orig())
})
vi.mock('../../services/forecast/forecast.service.remote.js', () => ({
    forecastService: { getForecast: vi.fn(), getIndustry: vi.fn(), getCompany: vi.fn(), writeNote: vi.fn() },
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
    questions: [{ node_id: 'n1', question: 'Does the Fed hike in January?', resolve_by: '2027-01-31', options: [{ label: 'Hikes', p: 0.4 }, { label: 'Holds', p: 0.6 }] }],
    lists: { swing: [{ symbol: 'JPM', name: 'JPMorgan', upside_pct: 18, timing: { verdict: 'now', why: 'a base that held' } }], long_term: [] },
    timing_record: null,
}
const INDUSTRY = {
    run: { as_of: '2026-11-27' }, row: { code: '40101010', level: 'sub_industry', name: 'Diversified Banks', near: w(0.7, 0.1, 'win'), far: w(0.3, 0.3) },
    paths: { near: [{ question: 'Does the Fed hike in January?', label: 'Hikes', helps: true, why: 'wider margins', resolve_by: '2027-01-31' }], far: [] },
    flags: [{ kind: 'move', line: 'Banks: win 40% → 70%.' }],
    companies: [{ symbol: 'JPM', name: 'JPMorgan', market_cap: 6e11, covered: true, call: { near: w(0.72, 0.1, 'win'), far: null } }, { symbol: 'BAC', name: 'Bank of America', market_cap: 3e11, covered: false, call: null }],
}
const COMPANY = {
    symbol: 'JPM', run: { as_of: '2026-11-27' }, line: 'The situation network (2026-11-27) — near, 0–6 months: the network calls JPM itself to win (72%). A forward test, untested.',
    paths: { on: 'company', name: 'JPM', near: [{ question: 'Does the Fed hike in January?', label: 'Hikes', helps: true }], far: [] },
    measured: { swing: 'Leans up: over its averages.', long: null },
    list: { book: 'swing', symbol: 'JPM', timing: { verdict: 'wait', wait_for: 'a pullback to 190', why: 'stretched' } },
}
const COVERAGE = [{ id: 'cv1', symbol: 'JPM', status: 'active', rating: 'buy', thesis: 'Net interest income holds up.' }]

const flush = () => act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve() })
const panel = () => screen.getByRole('dialog')
const title = () => panel().querySelector('.detail-panel__title').textContent

beforeEach(() => {
    forecastService.getForecast.mockResolvedValue(VIEW)
    forecastService.getIndustry.mockResolvedValue(INDUSTRY)
    forecastService.getCompany.mockResolvedValue(COMPANY)
    forecastService.writeNote.mockResolvedValue({ ok: true })
})
afterEach(() => { cleanup(); closePanel(); vi.clearAllMocks() })

async function open(props = {}) {
    const r = render(<ForecastViewPanel coverage={COVERAGE} {...props} />)
    act(() => openPanel(FORECAST_PANEL_ID))
    await flush()
    return r
}

describe('ForecastViewPanel — the view', () => {
    it('renders nothing until its panel opens, then reads the view', async () => {
        render(<ForecastViewPanel />)
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(forecastService.getForecast).not.toHaveBeenCalled()
        act(() => openPanel(FORECAST_PANEL_ID))
        await flush()
        expect(title()).toBe('Forecast view')
        expect(forecastService.getForecast).toHaveBeenCalledTimes(1)
    })

    it('says what is on the table: the note, the flags, the market as pushes, the questions, the lists', async () => {
        await open()
        const p = panel()
        expect(within(p).getByText('The events lean down.')).toBeTruthy()
        expect(within(p).getByText('If the Fed hikes: banks gain.')).toBeTruthy()
        expect(within(p).getByText('Banks: win 40% → 70%.')).toBeTruthy()
        expect(within(p).getByText('pushed up 20% · down 60%')).toBeTruthy()
        expect(within(p).getByText(/not a price forecast/)).toBeTruthy()
        expect(within(p).getByText('Does the Fed hike in January?')).toBeTruthy()
        expect(within(p).getByText('Hikes 40% · Holds 60%')).toBeTruthy()
        expect(within(p).getByText('Swing — months')).toBeTruthy()
        expect(within(p).getByText('Now')).toBeTruthy()
        expect(within(p).getByText('Nothing on this list right now.')).toBeTruthy()
        expect(within(p).getByText(/a forward test, untested/)).toBeTruthy()
    })

    it('the heat map: sectors by name, a call\'s letter, the colour of the lean; Far switches the window', async () => {
        await open()
        const banks = panel().querySelector('[data-code="40101010"]')
        expect(within(panel()).getByText('Financials')).toBeTruthy()
        expect(banks.className).toMatch(/fm-tile--up-3/)
        expect(within(banks).getByText('W')).toBeTruthy()
        expect(panel().querySelector('[data-code="60101010"]').className).toMatch(/fm-tile--down-4/)
        expect(within(panel().querySelector('[data-code="T_q"]')).queryByText('W')).toBeNull()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Far' }))
        expect(within(panel().querySelector('[data-code="T_q"]')).getByText('W')).toBeTruthy()
        expect(panel().querySelector('[data-code="60101010"]').className).toMatch(/fm-tile--none/)
    })

    it('before the first run it says so; a failed read offers a retry', async () => {
        forecastService.getForecast.mockResolvedValueOnce({ run: null })
        await open()
        expect(within(panel()).getByText(/no run yet/)).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getForecast.mockRejectedValueOnce(new Error('down'))
        await open()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Try again' }))
        await flush()
        expect(within(panel()).getByText('The events lean down.')).toBeTruthy()
    })

    it('the admin can write the note now; the view is read again after', async () => {
        await open()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Write the note' }))
        await flush()
        expect(forecastService.writeNote).toHaveBeenCalledTimes(1)
        expect(forecastService.getForecast).toHaveBeenCalledTimes(2)
    })
})

describe('ForecastViewPanel — an industry and a company', () => {
    it('a tile opens its industry: the calls, what drives it with why, its flags, its companies; back to the view', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        expect(forecastService.getIndustry).toHaveBeenCalledWith('40101010')
        expect(title()).toBe('Diversified Banks')
        const p = panel()
        expect(within(p).getByText(/Near \(0–6 months\): called to win, 70%\. Far \(6–24 months\): no call — win 30%, lose 30%\./)).toBeTruthy()
        expect(within(p).getByText(/Does the Fed hike in January\? → Hikes \(helps\)/)).toBeTruthy()
        expect(within(p).getByText('wider margins')).toBeTruthy()
        expect(within(p).getByText('Banks: win 40% → 70%.')).toBeTruthy()
        expect(within(p).getByText(/called to win, 72% ◆/)).toBeTruthy()
        fireEvent.click(within(p).getByRole('button', { name: '‹ Forecast' }))
        expect(title()).toBe('Forecast view')
    })

    it('a company opens its story — the network\'s line, what drives it, the list\'s timing, how it moves, the analyst; back to its industry', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        fireEvent.click(within(panel()).getByText('JPMorgan').closest('button'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('JPM')
        expect(title()).toBe('JPM')
        const p = panel()
        expect(within(p).getByText(/the network calls JPM itself to win \(72%\)/)).toBeTruthy()
        expect(within(p).getByText('What drives its own call')).toBeTruthy()
        expect(within(p).getByText(/Wait — for a pullback to 190\./)).toBeTruthy()
        expect(within(p).getByText('Leans up: over its averages.')).toBeTruthy()
        expect(within(p).getByText('Net interest income holds up.')).toBeTruthy()
        fireEvent.click(within(p).getByRole('button', { name: '‹ Diversified Banks' }))
        await flush()
        expect(title()).toBe('Diversified Banks')
    })

    it('a card\'s focus opens straight on a company; with no network read the analyst\'s thesis still shows', async () => {
        forecastService.getCompany.mockRejectedValueOnce(new Error('404'))
        await open({ focus: { symbol: 'jpm' } })
        expect(title()).toBe('JPM')
        expect(within(panel()).getByText(/The network has no read on it/)).toBeTruthy()
        expect(within(panel()).getByText('Net interest income holds up.')).toBeTruthy()
    })

    it('a list row opens the company', async () => {
        await open()
        fireEvent.click(within(panel()).getByText('JPMorgan').closest('button'))
        await flush()
        expect(title()).toBe('JPM')
    })
})
