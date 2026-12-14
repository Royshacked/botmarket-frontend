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
    forecastService: { getForecast: vi.fn(), getLists: vi.fn(), getIndustry: vi.fn(), getCompany: vi.fn(), writeNote: vi.fn(), getBook: vi.fn(), getHeat: vi.fn(), getNetwork: vi.fn(), getEntity: vi.fn(), getList: vi.fn() },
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
    forecastService.getLists.mockResolvedValue(LISTS)
    forecastService.getIndustry.mockResolvedValue(INDUSTRY)
    forecastService.getCompany.mockResolvedValue(COMPANY)
    forecastService.writeNote.mockResolvedValue({ ok: true })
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
        expect(within(panel()).getAllByRole('tab').map(t => t.textContent)).toEqual(['Heat map', 'The view', 'Heating up', 'Cooling down', 'Swing', 'Long term', 'Covered'])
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
        expect(forecastService.getEntity).toHaveBeenCalledWith('S_60')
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
        expect(forecastService.getEntity).toHaveBeenCalledWith('40101010')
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

    it('the admin writes the note from The view; the view is read again after', async () => {
        await open()
        expect(within(panel()).queryByRole('button', { name: 'Write the note' })).toBeNull()
        tab('The view')
        fireEvent.click(within(panel()).getByRole('button', { name: 'Write the note' }))
        await flush()
        expect(forecastService.writeNote).toHaveBeenCalledTimes(1)
        expect(forecastService.getForecast).toHaveBeenCalledTimes(2)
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

    it('a company opens its story — its near / far charts, how it moves; back to its page at once', async () => {
        await open()
        fireEvent.click(panel().querySelector('[data-code="40101010"]'))
        await flush()
        await flush()
        fireEvent.click(within(panel()).getByText('JPMorgan'))
        await flush()
        expect(forecastService.getCompany).toHaveBeenCalledWith('JPM')
        expect(title()).toBe('JPM')
        const p = panel()
        expect(p.querySelectorAll('.fv-odds__chart svg')).toHaveLength(1)
        expect(within(p).getByText(/Dec 12, 2026 – Jun 12, 2027/)).toBeTruthy()
        expect(within(p).getByText('Leans up: over its averages.')).toBeTruthy()
        expect(within(p).queryByText(/On the Swing list/)).toBeNull()
        fireEvent.click(within(p).getByRole('button', { name: '‹ Diversified Banks' }))
        expect(title()).toBe('Diversified Banks')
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

    it("the company page's order (Roy, 2026-12-08): the bottom line · his odds · the story · the odds week by week · the trade · the setup · lift / sink", async () => {
        const story = { text: 'QUBT is a small quantum firm.', written_on: '2026-12-01', about: [], questions: [],
            up: [{ node_id: 'm1', question: 'Q up?', answer: 'Yes', p: 0.4, size: 'large', window: 'far', why: 'lift', decided_by: '2027-06-30' }], down: [] }
        const trade = { has_trade: true, why: 'A buy.', made_at: '2026-12-07T10:00:00Z', horizons: [{ key: 'h1', ends_on: '2027-03-01', verdict: 'buy', pt: 12, implied_pct: 20,
            scenarios: [{ key: 'u', label: 'Up', direction: 'up', p: 0.6, price: 14 }, { key: 'd', label: 'Down', direction: 'down', p: 0.4, price: 8 }] }] }
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'QUBT', story, trade, setups: null })
        await open({ focus: { symbol: 'qubt' } })
        const text = panel().textContent
        const at = (s) => { const i = text.indexOf(s); expect(i, s).toBeGreaterThanOrEqual(0); return i }
        const order = [at('Buy — but wait for an entry.'), at('Until Mar 1, 2027: rise 60%, fall 40%'), at('QUBT is a small quantum firm.'), at('The odds week by week'), at('The house’s trade'), at('The setup'), at('What could lift it')]
        // His odds are the one result up top: the network's lines are not shown beside them.
        expect(text.includes('Near term: win')).toBe(false)
        expect([...order].sort((a, b) => a - b)).toEqual(order)
        // The two charts: near term (swing) and long term, the latter not clear here.
        expect(within(panel()).getByText('Near term (swing)')).toBeTruthy()
        expect(within(panel()).getByText('Not clear — nothing the network waits for acts in it.')).toBeTruthy()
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

    it('a list row opens the company', async () => {
        await open()
        tab('Swing')
        fireEvent.click(within(panel()).getByText('JPM').closest('button'))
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
    it('shows the near / far of the theme it sits in, said plainly', async () => {
        forecastService.getCompany.mockResolvedValueOnce({ ...COMPANY, symbol: 'SNDK', read: false, from: { code: 'T_ai', name: 'AI chips', kind: 'theme' }, story: null })
        await open({ focus: { symbol: 'sndk' } })
        expect(within(panel()).getByText(/The network did not read SNDK this week; this is AI chips’s, the theme it sits in\./)).toBeTruthy()
        expect(panel().querySelectorAll('.fv-odds__chart').length).toBe(2)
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
