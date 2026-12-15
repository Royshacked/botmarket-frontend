import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { ForecastViewPanel, FORECAST_PANEL_ID, HEAT_SHOWN } from './ForecastViewPanel.jsx'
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
    forecastService: { getForecast: vi.fn(), getCompany: vi.fn(), getBook: vi.fn(), getHeat: vi.fn(), getNetwork: vi.fn(), getEntity: vi.fn(), getList: vi.fn() },
}))

const w = (p_win, p_lose, call = null) => ({ p_win, p_lose, call, heat: p_win - p_lose, settled: 0 })
// The view on the new network (Roy, 2026-12-14: the old network is off): the house's reads, the calls, the warnings.
const VIEW = {
    week: '2026-12-12',
    house: [{ code: 'E_US', kind: 'economy', name: 'The US economy', text: 'Spending holds up; jobs soften.', week: '2026-12-12' }],
    calls: { near: { up: [{ code: 'M_SPY', name: 'S&P 500', kind: 'index', symbol: 'SPY', size: 'small', p: 0.65 }], down: [{ code: '60101010', name: 'Mortgage REITs', kind: 'industry', size: 'medium', p: 0.7 }] },
        far: { up: [], down: [] } },
    warnings: [{ code: 'S_40', name: 'Financials', kind: 'sector', warning: 'crisis', window: 'far', p: 0.55, rise: null }, { code: 'C_ASTS', name: 'AST SpaceMobile', kind: 'company', warning: 'upside', window: 'near', p: 0.6, rise: 0.2 }],
    industries: [
        { code: '40101010', level: 'sub_industry', name: 'Diversified Banks', sector: '40', near: w(0.7, 0.1, 'win'), far: w(0.3, 0.3) },
        { code: '60101010', level: 'sub_industry', name: 'Mortgage REITs', sector: '60', near: w(0.05, 0.95, 'lose'), far: null },
    ],
    sectors: { 40: 'Financials', 60: 'Real Estate' },
    themes: [{ code: 'T_q', name: 'Quantum', near: w(0.4, 0.1), far: w(0.62, 0.1, 'win') }],
}
const COMPANY = {
    symbol: 'JPM', run: { as_of: '2026-11-27' }, line: 'The situation network (2026-11-27) — near, 0–6 months: the network calls JPM itself to win (72%). A forward test, untested.',
    lead: { near: { on: 'company', name: 'JPM', call: 'win', p: 0.72 }, far: null },
    odds: { near: { window: 'near', on: 'company', name: 'JPM', call: 'win', p_win: 0.72, p_lose: 0.1 }, far: { window: 'far', on: 'industry', name: 'Diversified Banks', call: null, p_win: 0.3, p_lose: 0.3 } },
    paths: { on: 'company', name: 'JPM', near: [{ question: 'Does the Fed hike in January?', label: 'Hikes', helps: true }], far: [] },
    measured: { swing: 'Leans up: over its averages.', long: null },
    // The new network's company page (2026-12-13): its near / far and their path week by week (the two charts).
    read: true, from: null, near: { from: '2026-12-12', to: '2027-06-12', p_win: 0.72, p_lose: 0.1, heat: 0.62, call: { side: 'up', size: 'small' } }, far: null,
    path: [{ week: '2026-12-05', near: { p_win: 0.6, p_lose: 0.2 }, far: null }, { week: '2026-12-12', near: { p_win: 0.72, p_lose: 0.1 }, far: null }],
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
// THE NEW NETWORK (network-ui.md, 2026-12-13): the map near / far, the Swing and Long term lists, an entity's page.
const h = (p_win, p_lose, call = null) => ({ from: '2026-12-12', to: '2027-06-12', heat: p_win - p_lose, p_win, p_lose, call })
const NET = { week: '2026-12-12', window: 'near',
    sectors: [{ code: 'S_40', name: 'Financials', kind: 'sector', heat: h(0.5, 0.2) }, { code: 'S_60', name: 'Real Estate', kind: 'sector', heat: h(0.1, 0.6) }],
    industries: [
        { code: '40101010', name: 'Diversified Banks', kind: 'industry', sector: 'S_40', heat: h(0.7, 0.1, { side: 'up', size: 'small' }) },
        { code: '60101010', name: 'Mortgage REITs', kind: 'industry', sector: 'S_60', heat: h(0.05, 0.9, { side: 'down', size: 'medium' }) },
    ],
    themes: [{ code: 'T_q', name: 'Quantum', kind: 'theme', heat: h(0.4, 0.1) }] }
const ENTITY = { code: '40101010', name: 'Diversified Banks', kind: 'industry', week: '2026-12-12', parents: [{ code: 'S_40', name: 'Financials' }],
    now: [{ text: 'Loan growth picked up in November.', as_of: '2026-12-10' }],
    near: h(0.7, 0.1, { side: 'up', size: 'small' }), far: null,
    path: [{ week: '2026-12-05', near: h(0.3, 0.1), far: null }, { week: '2026-12-12', near: h(0.7, 0.1, { side: 'up', size: 'small' }), far: null }],
    decided: [{ text: 'Does the Fed cut in January?', date: '2027-01-28', dated: 'set', answers: [{ label: 'Cuts', p: 0.6, moves: 'up', size: 'small' }, { label: 'Holds', p: 0.4, moves: 'none', size: 'none' }] },
        { text: 'Does the merger close?', date: '2027-06-30', dated: 'assessed', answers: [] }],
    movers: [{ text: 'Does the Fed cut in January?', helps: true, from: null }, { text: 'Recession by mid-2027?', helps: false, from: 'Financials' }],
    companies: [{ symbol: 'JPM', name: 'JPMorgan', traded: true, heat: h(0.72, 0.1) }, { symbol: 'BAC', name: 'Bank of America', traded: false, heat: null }] }
const LIST = [{ symbol: 'JPM', verdict: 'buy', ends_on: '2027-03-31', months: 3.6, fill: 0.15, term: 'swing', pt: 260, implied_pct: 18, odds: 0.65, made_at: '2026-12-09' },
    { symbol: 'GEV', verdict: 'buy', ends_on: '2028-12-31', months: 24.6, fill: 1, term: 'long_term', pt: 900, implied_pct: 32, odds: 0.7, made_at: '2026-12-09' }]
const flush = () => act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve() })
const panel = () => screen.getByRole('dialog')
const title = () => panel().querySelector('.detail-panel__title').textContent
const tab = (name) => fireEvent.click(within(panel()).getByRole('tab', { name }))

beforeEach(() => {
    forecastService.getForecast.mockResolvedValue(VIEW)
    forecastService.getCompany.mockResolvedValue(COMPANY)
    forecastService.getBook.mockResolvedValue(BOOK)
    forecastService.getHeat.mockResolvedValue(HEAT)
    forecastService.getNetwork.mockResolvedValue(NET)
    forecastService.getEntity.mockResolvedValue(ENTITY)
    forecastService.getList.mockResolvedValue(LIST)
})
afterEach(() => { cleanup(); closePanel(); vi.clearAllMocks() })

async function open(props = {}) {
    const r = render(<ForecastViewPanel {...props} />)
    act(() => openPanel(FORECAST_PANEL_ID))
    await flush()
    return r
}

describe('ForecastViewPanel — the four tabs', () => {
    it('renders nothing until its panel opens, then reads the view, the list and the map; opens on the Heat map', async () => {
        render(<ForecastViewPanel />)
        expect(screen.queryByRole('dialog')).toBeNull()
        expect(forecastService.getForecast).not.toHaveBeenCalled()
        act(() => openPanel(FORECAST_PANEL_ID))
        await flush()
        expect(title()).toBe('Analysis')
        // Swing and Long term again (Roy, 2026-12-13: back to near / far).
        expect(within(panel()).getAllByRole('tab').map(t => t.textContent)).toEqual(['Heat map', 'The view', ...(HEAT_SHOWN ? ['Heating up', 'Cooling down'] : []), 'Swing', 'Long term', 'Covered'])
        expect(within(panel()).getByRole('tab', { name: 'Heat map' }).getAttribute('aria-selected')).toBe('true')
        expect(forecastService.getForecast).toHaveBeenCalledTimes(1)
        expect(forecastService.getList).toHaveBeenCalledTimes(1)
        expect(forecastService.getNetwork).toHaveBeenCalledWith('near')
    })

    it('Heat map on the new network: sectors by name, the sector as a whole first, a call\'s letter, the colour; Long term re-reads it', async () => {
        await open()
        const p = panel()
        expect([...p.querySelectorAll('.fm-sector__head')].map(x => x.textContent)).toEqual(['Themes', 'Financials', 'Real Estate'])
        const fin = within(p).getByRole('generic', { name: 'Financials' })
        expect([...fin.querySelectorAll('.fm-tile')].map(t => t.getAttribute('data-code'))).toEqual(['S_40', '40101010'])
        expect(fin.querySelector('[data-code="S_40"]').className).toMatch(/fm-tile--whole/)
        const banks = p.querySelector('[data-code="40101010"]')
        expect(within(banks).getByText('70% / 10%')).toBeTruthy()
        expect(within(banks).getByLabelText('Called to win')).toBeTruthy()
        expect(banks.className).toMatch(/fm-tile--up/)
        expect(within(p.querySelector('[data-code="60101010"]')).getByLabelText('Called to lose')).toBeTruthy()
        expect(within(p).getByRole('button', { name: 'Near term (swing)' }).getAttribute('aria-pressed')).toBe('true')
        fireEvent.click(within(p).getByRole('button', { name: 'Long term' }))
        await flush()
        expect(forecastService.getNetwork).toHaveBeenLastCalledWith('far')
    })

    it('The view on the new network: the house\'s read, the warnings, the calls near and long term, how to read it; each name opens its page', async () => {
        await open()
        tab('The view')
        const p = panel()
        expect(within(p).getByText('Spending holds up; jobs soften.')).toBeTruthy()
        const warn = within(p).getByRole('list', { name: 'Warnings' })
        expect(warn.textContent).toMatch(/Financials.*Crisis — 55% chance of a large fall, long term\./)
        expect(warn.textContent).toMatch(/AST SpaceMobile.*Upside — 60% chance of a large rise, near term, up 20 points this week\./)
        const near = within(p).getByRole('list', { name: 'The calls, near term' })
        expect(near.textContent).toMatch(/S&P 500.*Up: 65% chance of at least a small rise\..*Mortgage REITs.*Down: 70% chance of at least a medium fall\./)
        expect(within(p).getByText('No calls long term this week.')).toBeTruthy()
        expect(within(p).getByText(/not advice to buy or sell/)).toBeTruthy()
        expect(within(p).queryByRole('button', { name: 'Write the note' })).toBeNull()
        fireEvent.click(within(near).getByRole('button', { name: 'S&P 500' }))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('SPY')
        cleanup(); closePanel()
        await open()
        tab('The view')
        fireEvent.click(within(within(panel()).getByRole('list', { name: 'Warnings' })).getByRole('button', { name: 'AST SpaceMobile' }))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('ASTS')
        cleanup(); closePanel()
        await open()
        tab('The view')
        fireEvent.click(within(within(panel()).getByRole('list', { name: 'Warnings' })).getByRole('button', { name: 'Financials' }))
        await flush()
        expect(forecastService.getEntity).toHaveBeenCalledWith('S_40')
    })

    it('Covered: every live coverage of both books, its rating and upside; a row opens the company', async () => {
        await open()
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
    })

    it('Swing and Long term (network-ui.md 1, 6): a row a horizon by its term, its verdict, its horizon as a diagonal, target and odds; an empty list says so', async () => {
        await open()
        tab('Swing')
        const rows = within(within(panel()).getByRole('list', { name: 'Swing' })).getAllByRole('button')
        expect(rows).toHaveLength(1)
        expect(rows[0].textContent).toMatch(/JPM.*buy.*until Mar 31, 2027.*target \$260 \(\+18%\).*odds 65%/)
        const diag = within(rows[0]).getByRole('img', { name: 'Horizon 3.6 months' })
        expect(diag.style.getPropertyValue('--fv-diag')).toBe('15%')
        tab('Long term')
        const long = within(within(panel()).getByRole('list', { name: 'Long term' })).getAllByRole('button')
        expect(within(long[0]).getByRole('img', { name: 'Horizon 2.1 years' }).style.getPropertyValue('--fv-diag')).toBe('100%')
        cleanup(); closePanel()
        // One row a name a term (Roy, 2026-12-13): two long-term horizons of one name on one row, nearest first.
        forecastService.getList.mockResolvedValueOnce([{ symbol: 'NVDA', verdict: 'buy', ends_on: '2027-06-30', months: 6.5, fill: 0.27, term: 'long_term', pt: 155, odds: 0.6,
            horizons: [{ verdict: 'buy', ends_on: '2027-06-30', months: 6.5, fill: 0.27, pt: 155, odds: 0.6 }, { verdict: 'buy', ends_on: '2027-12-31', months: 12.6, fill: 0.53, pt: 149, odds: 0.55 }] }])
        await open()
        tab('Long term')
        const nv = within(within(panel()).getByRole('list', { name: 'Long term' })).getAllByRole('button')
        expect(nv).toHaveLength(1)
        expect(nv[0].textContent).toMatch(/NVDA.*until Jun 30, 2027.*target \$155.*until Dec 31, 2027.*target \$149/)
        expect(within(nv[0]).getAllByRole('img', { name: /^Horizon/ })).toHaveLength(2)
        cleanup(); closePanel()
        forecastService.getList.mockResolvedValueOnce([])
        await open()
        tab('Swing')
        expect(within(panel()).getByText('Nothing on the list right now.')).toBeTruthy()
    })

    it('before the first run it says so; a failed read offers a retry', async () => {
        forecastService.getNetwork.mockResolvedValueOnce({ week: null })
        await open()
        expect(within(panel()).getByText('No forecast yet.')).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getNetwork.mockRejectedValueOnce(new Error('down'))
        await open()
        fireEvent.click(within(panel()).getByRole('button', { name: 'Try again' }))
        await flush()
        expect(panel().querySelector('[data-code="40101010"]')).toBeTruthy()
    })

    it('the list is its own read: the map shows while it loads, and a failed list offers a retry', async () => {
        let done
        forecastService.getList.mockReturnValueOnce(new Promise(r => { done = r }))
        await open()
        expect(panel().querySelector('[data-code="40101010"]')).toBeTruthy()
        tab('Swing')
        expect(within(panel()).getByText('Loading the list…')).toBeTruthy()
        await act(async () => { done(LIST) })
        expect(within(panel()).getByText('JPM')).toBeTruthy()
        cleanup(); closePanel()
        forecastService.getList.mockRejectedValueOnce(new Error('slow'))
        await open()
        tab('Swing')
        expect(within(panel()).getByText(/Couldn’t load the list/)).toBeTruthy()
    })
})

describe('ForecastViewPanel — an industry and a company', () => {
    it('a tile opens its page: what is happening, its near / far charts, what is decided when — set or assessed —, what moves it, its companies; back', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        await flush()
        expect(forecastService.getEntity).toHaveBeenCalledWith('40101010')
        expect(title()).toBe('Diversified Banks')
        const p = panel()
        expect(within(p).getByText('Loan growth picked up in November.')).toBeTruthy()
        expect(within(p).getByText(/Near term \(swing\): win 70% · lose 10% — called up small\. Long term: not clear\./)).toBeTruthy()
        expect(within(p).getByText('Not clear — nothing the network waits for acts in it.')).toBeTruthy()
        expect(p.querySelectorAll('.fv-odds__chart svg')).toHaveLength(1)
        expect(within(p).getByText('Jan 28, 2027')).toBeTruthy()
        expect(within(p).getByText('about Jun 30, 2027')).toBeTruthy()
        expect(within(p).getByText(/Cuts 60% \(up small\) · Holds 40%/)).toBeTruthy()
        expect(within(p).getByText(/Against: Recession by mid-2027\?/)).toBeTruthy()
        const t = within(p).getByRole('table', { name: 'Companies' })
        expect(within(t).getAllByRole('row')).toHaveLength(3)
        fireEvent.click(within(p).getByRole('button', { name: 'Financials' }))
        await flush()
        expect(forecastService.getEntity).toHaveBeenLastCalledWith('S_40')
        fireEvent.click(within(p).getByRole('button', { name: '‹ Analysis' }))
        expect(title()).toBe('Analysis')
    })

    it('a company opens its page — and the page ends with the story: no charts, no measured lines; back to its industry at once', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        await flush()
        fireEvent.click(within(panel()).getByText('JPMorgan'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('JPM')
        expect(title()).toBe('JPM')
        const p = panel()
        expect(p.querySelectorAll('.fv-odds__chart')).toHaveLength(0)
        expect(within(p).queryByText('Leans up: over its averages.')).toBeNull()
        fireEvent.click(within(p).getByRole('button', { name: '‹ Diversified Banks' }))
        expect(title()).toBe('Diversified Banks')
    })

    it("a company's STORY: the week's paragraph, who wrote it, how the network reads it — no lift / sink lists, no questions (Roy, 2026-12-14: the page ends there)", async () => {
        const up = { node_id: 'm1', question: 'Does the US fund a quantum program above $2B?', answer: 'Yes', p: 0.4, size: 'large', window: 'far', why: 'federal money', decided_by: '2027-06-30' }
        const story = { text: 'QUBT is a small quantum firm.', written_on: '2026-12-01', about: [{ part: 'co:QUBT', exposure: 'its own story' }], up: [up], down: [], questions: [] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story })
        await open({ focus: { symbol: 'qubt' } })
        const p = panel()
        expect(within(p).getByText('QUBT is a small quantum firm.')).toBeTruthy()
        expect(within(p).getByText('How the network reads it: its own story')).toBeTruthy()
        expect(within(p).queryByText('What could lift it')).toBeNull()
        expect(within(p).queryByText('The open questions')).toBeNull()
    })

    it("the company page (Roy, 2026-12-14): the head · what to do · the story — and nothing after it", async () => {
        const story = { text: 'QUBT is a small quantum firm.', written_on: '2026-12-01', about: [], questions: [], up: [], down: [] }
        const trade = { has_trade: true, why: 'A buy.', made_at: '2026-12-07T10:00:00Z', horizons: [{ key: 'h1', ends_on: '2027-03-01', verdict: 'buy', pt: 12, implied_pct: 20,
            scenarios: [{ key: 'u', label: 'Up', direction: 'up', p: 0.6, price: 14 }, { key: 'd', label: 'Down', direction: 'down', p: 0.4, price: 8 }] }] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story, trade, setups: null, warnings: [{ kind: 'crisis', window: 'near', p: 0.6, carried_by: ['x'] }] })
        await open({ focus: { symbol: 'qubt' } })
        const text = panel().textContent
        const at = (s) => { const i = text.indexOf(s); expect(i, s).toBeGreaterThanOrEqual(0); return i }
        const order = [at('Buy — but wait for an entry.'), at('Buy once the chart offers a good entry and hold to Mar 1, 2027 for a target of about $12 — a 20% rise, with a 60% chance it rises.'),
            at('QUBT is a small quantum firm.')]
        expect([...order].sort((a, b) => a - b)).toEqual(order)
        for (const gone of ['The odds week by week', 'The house’s trade', 'The setup', 'What could lift it', 'How it moves', 'Warning: a large fall', 'Until Mar 1, 2027: rise']) expect(text.includes(gone), gone).toBe(false)
        // Nothing to build yet (no plan): no Build trade.
        expect(within(panel()).queryByRole('button', { name: 'Build trade' })).toBeNull()
    })

    it('every way to trade it is explained, each with its own Build trade (Roy, 2026-12-14: "if there are few optional trades, he explains all of them")', async () => {
        const plan = (price, target) => ({ entry: { kind: 'limit', price }, stop: price - 10, targets: [target], when: { kind: 'now' }, odds: { fill: 0.8, win: 0.5, lose: 0.5 }, rr: 1.5 })
        const trade = { has_trade: true, made_at: '2026-12-07T10:00:00Z', horizons: [
            { key: 'h1', ends_on: '2027-03-01', verdict: 'buy', pt: 120, implied_pct: 20, scenarios: [] },
            { key: 'h2', ends_on: '2027-12-31', verdict: 'buy', pt: 150, implied_pct: 50, scenarios: [] }] }
        const setups = { combined: { key: 'combined', side: 'long', ends_on: '2027-12-31', parts: [] }, horizons: [
            { key: 'h1', ends_on: '2027-03-01', side: 'long', setup: true, scenarios: [plan(100, 120)] },
            { key: 'h2', ends_on: '2027-12-31', side: 'long', setup: true, scenarios: [plan(98, 150)] }] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story: null, trade, setups })
        await open({ focus: { symbol: 'qubt' } })
        const p = panel()
        expect(within(p).getByText('3 ways to trade it:')).toBeTruthy()
        expect(within(p).getByText('Buy on a dip to $100, and hold to Mar 1, 2027 with a target at $120, stop at $90. That is a 20% rise, and there is a 50% chance it gets there.')).toBeTruthy()
        expect(within(p).getByText(/^Buy on a dip to \$98, and hold to Dec 31, 2027 with a target at \$150/)).toBeTruthy()
        expect(within(p).getByText(/^Swing — to Mar 1, 2027$|^Long term — to Mar 1, 2027$/)).toBeTruthy()
        expect(within(p).getByText(/Or hold them as one position: 2 parts/)).toBeTruthy()
        expect(within(p).getAllByRole('button', { name: 'Build trade' })).toHaveLength(3)
    })

    it("a company's story with no written text yet: said plainly", async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story: { text: null, written_on: null, about: [], up: [], down: [], questions: [] } })
        await open({ focus: { symbol: 'qubt' } })
        expect(within(panel()).getByText(/The written story comes with the network’s next weekly read of QUBT/)).toBeTruthy()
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

    it("the house's trade on top, then the analyst's story — the old coverage not shown", async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: TRADE, story: { text: 'JPM lends money.', written_on: '2026-12-04', by: 'prometheus', up: [], down: [], questions: [] } })
        await open({ focus: { symbol: 'JPM' } })
        const p = panel()
        expect(within(p).getByText(/hold to Mar 1, 2027 for a target of about \$260 — an 18% rise, with a 60% chance it rises\./)).toBeTruthy()
        expect(within(p).getByText('Written 2026-12-04 by the house’s analyst.')).toBeTruthy()
        expect(within(p).queryByText('The analyst')).toBeNull()
    })

    it('how big the move: each window\'s ladder in percent of its own move, between what to do and the story', async () => {
        const near = { p_win: 0.43, p_lose: 0.4, ladder: { line: '43% up (34% by 30%+, 27% by 60%+) · 40% down (32% by 30%+, 25% by 60%+)' } }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: TRADE, near, far: null, story: { text: 'JPM lends money.', written_on: '2026-12-04', by: 'prometheus', up: [], down: [], questions: [] } })
        await open({ focus: { symbol: 'JPM' } })
        const p = panel()
        expect(within(p).getByText('How big the move')).toBeTruthy()
        expect(within(p).getByText(/43% up \(34% by 30%\+, 27% by 60%\+\)/)).toBeTruthy()
        expect(within(p).queryByText(/Long term:/)).toBeNull()
    })

    it('no trade and no story: said plainly', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: null, story: null })
        await open({ focus: { symbol: 'JPM' } })
        expect(within(panel()).getByText('Nothing on JPM yet: the house has no trade or story on it.')).toBeTruthy()
    })

    it('a trade that could not be READ is said as one — never "has not looked" (CR 2026-12-04)', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, trade: null, trade_unread: true })
        await open({ focus: { symbol: 'JPM' } })
        expect(within(panel()).getByText(/could not be read just now/)).toBeTruthy()
        expect(within(panel()).queryByText(/has not looked/)).toBeNull()
    })

    it('a list row opens the company', async () => {
        await open()
        tab('Swing')
        fireEvent.click(within(panel()).getByText('JPM').closest('button'))
        await flush()
        expect(title()).toBe('JPM')
    })
})

// Hidden until there are enough reads (Roy, 2026-12-15): these run again when HEAT_SHOWN is turned back on.
describe.skipIf(!HEAT_SHOWN)('ForecastViewPanel — Heating up · Cooling down', () => {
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
        expect(forecastService.getEntity).toHaveBeenCalledWith('10101010')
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

describe('ForecastViewPanel — a company the network did not read', () => {
    it('with no trade and no story it says there is nothing on it yet — no charts (Roy, 2026-12-14: the page ends with the story)', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'SNDK', read: false, from: { code: 'T_ai', name: 'AI chips', kind: 'theme' }, story: null })
        await open({ focus: { symbol: 'sndk' } })
        expect(within(panel()).getByText('Nothing on SNDK yet: the house has no trade or story on it.')).toBeTruthy()
        expect(panel().querySelectorAll('.fv-odds__chart').length).toBe(0)
    })
})

describe('the warnings and the weekly story (Roy, 2026-12-14)', () => {
    it('shows a large-fall warning with what carries it, and nothing when there is none', async () => {
        const { Warnings } = await import('./NetworkView.jsx')
        const { container, rerender } = render(<Warnings warnings={[{ kind: 'crisis', window: 'near', p: 0.3, was: 0.18, rise: 0.12, carried_by: ['Will the Fed cut in March?'] }]} />)
        expect(container.textContent).toMatch(/Warning: a large fall near term \(swing\) — 30%/)
        expect(container.textContent).toMatch(/up from 18% last week/)
        expect(container.textContent).toMatch(/Carried by: Will the Fed cut in March\?/)
        rerender(<Warnings warnings={[]} />)
        expect(container.textContent).toBe('')
    })
})

describe('the house\'s weekly read on top of the map (Roy, 2026-12-14)', () => {
    it('shows the economy\'s and the world\'s stories, each opening its page', async () => {
        const { NetworkMap } = await import('./NetworkView.jsx')
        const onPick = vi.fn()
        render(<NetworkMap net={{ status: 'ok', data: { week: '2026-12-12', window: 'near', house: [{ code: 'macro', kind: 'economy', name: 'The US economy', text: 'Growth is slowing.', week: '2026-12-12' }, { code: 'world', kind: 'world', name: 'The world', text: 'Trade talks drag on.', week: '2026-12-12' }], sectors: [], industries: [], themes: [] } }} onRetry={() => {}} onPick={onPick} />)
        expect(screen.getByText('Growth is slowing.')).toBeTruthy()
        expect(screen.getByText('Trade talks drag on.')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'The US economy' }))
        expect(onPick).toHaveBeenCalledWith('macro')
    })
})

describe('the market row (Roy, 2026-12-14)', () => {
    it('shows the indices as tiles that open their fund\'s page', async () => {
        const { NetworkMap } = await import('./NetworkView.jsx')
        const onPick = vi.fn(), onCompany = vi.fn()
        render(<NetworkMap net={{ status: 'ok', data: { week: '2026-12-12', window: 'near', indices: [{ code: 'M_SPY', symbol: 'SPY', kind: 'index', name: 'S&P 500', near: null, far: null, heat: null }], sectors: [], industries: [], themes: [] } }} onRetry={() => {}} onPick={onPick} onCompany={onCompany} />)
        const row = screen.getByLabelText('The market')
        fireEvent.click(within(row).getByText('S&P 500'))
        expect(onCompany).toHaveBeenCalledWith('SPY')
        expect(onPick).not.toHaveBeenCalled()
    })
})
