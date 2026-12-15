import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { HouseSetupCards, NetworkMap, TheList } from './NetworkView.jsx'
import { tileOf, readingText, sizeArrows, networkBySector, diagonalStyle, horizonText, datedText, answersText, planOddsText, spanText, chartPath, nowLabel, nowClass, nowTitle } from './networkView.utils.js'
import { mentorService } from '../../services/mentor/mentor.service.remote.js'

// The company page's setups apart, each with its odds and Build trade (network-ui.md 7, 8, 12), and the pure helpers.

vi.mock('../../services/mentor/mentor.service.remote.js', () => ({
    mentorService: { previewFromHouse: vi.fn(), confirmFromHouse: vi.fn() },
}))
vi.mock('../../customHooks/useBrokerAccounts.js', () => ({
    useBrokerAccounts: () => ({ availableAccounts: [{ id: 'p1', name: 'Paper', broker: 'paper' }], selectedAccounts: ['p1'], setSelectedAccounts: () => {}, mainAccountId: 'p1', setMainAccountId: () => {} }),
}))
vi.mock('../AccountSelector/AccountSelector.jsx', () => ({ AccountSelector: () => <div>accounts</div> }))
vi.mock('../MentorPanel/SetupSummary.jsx', () => ({ SetupSummary: ({ setup }) => <div data-testid="summary">{setup.asset}</div> }))

const flush = () => act(async () => { for (let i = 0; i < 4; i++) await Promise.resolve() })
afterEach(() => { cleanup(); vi.clearAllMocks() })

const plan = (id, entry, stop, target, odds) => ({ id, label: 'a pullback', entry: { kind: 'limit', price: entry }, stop, targets: [target], rr: 2, when: { kind: 'now' }, valid_until: '2027-06-30', filled: null, odds })
const TRADE = { horizons: [{ key: 'h1', ends_on: '2027-03-01', verdict: 'buy' }, { key: 'h2', ends_on: '2027-12-01', verdict: 'buy' }, { key: 'h3', ends_on: '2028-06-01', verdict: 'hold' }] }
const SETUPS = {
    horizons: [
        { key: 'h1', ends_on: '2027-03-01', side: 'long', setup: true, why: 'A dip to buy.', scenarios: [plan('A', 95, 90, 110, { fill: 0.7, win: 0.6, lose: 0.4 })] },
        { key: 'h2', ends_on: '2027-12-01', side: 'long', setup: false, why: 'falling too fast', scenarios: [] },
    ],
    combined: { key: 'combined', side: 'long', ends_on: '2027-12-01', parts: [plan('A', 95, 90, 110, { fill: 0.7, win: 0.6, lose: 0.4 })] },
    conflict: null,
}

describe('HouseSetupCards', () => {
    it('each BUY / SELL horizon apart and the combined plan, each with its odds; Build trade only where there is a plan; no HOLD', () => {
        render(<HouseSetupCards symbol="ACME" trade={TRADE} setups={SETUPS} />)
        expect(screen.getByText('buy until Mar 1, 2027')).toBeTruthy()
        expect(screen.getByText('buy until Dec 1, 2027')).toBeTruthy()
        expect(screen.queryByText(/hold until/)).toBeNull()
        expect(screen.getByText('No plan for now — falling too fast')).toBeTruthy()
        expect(screen.getByText(/Both together — until Dec 1, 2027/)).toBeTruthy()
        expect(screen.getAllByText(/win 60% · lose 40% · fills 70%/)).toHaveLength(2)
        expect(screen.getAllByRole('button', { name: 'Build trade' })).toHaveLength(2)
    })

    it('Build trade opens the form: size it, then Generate saves the house\'s plan at that size', async () => {
        mentorService.previewFromHouse.mockResolvedValue({ setups: [{ asset: 'ACME' }], readiness: [{ ready: true, missing: [] }], problems: [] })
        mentorService.confirmFromHouse.mockResolvedValue({ ok: true })
        render(<HouseSetupCards symbol="ACME" trade={TRADE} setups={SETUPS} />)
        fireEvent.click(screen.getAllByRole('button', { name: 'Build trade' })[0])
        const form = screen.getByLabelText(/Build trade — buy until Mar 1, 2027/)
        expect(within(form).getByRole('button', { name: 'Generate setup' }).disabled).toBe(true)
        fireEvent.change(within(form).getByLabelText('Amount'), { target: { value: '500' } })
        fireEvent.click(within(form).getByRole('button', { name: 'Size it' }))
        await flush()
        expect(mentorService.previewFromHouse).toHaveBeenCalledWith(expect.objectContaining({ symbol: 'ACME', plan: 'h1', sizing: { unit: 'risk_cash', value: 500 } }))
        expect(within(form).getByTestId('summary').textContent).toBe('ACME')
        fireEvent.click(within(form).getByRole('button', { name: 'Generate setup' }))
        await flush()
        expect(mentorService.confirmFromHouse).toHaveBeenCalledWith(expect.objectContaining({ symbol: 'ACME', plan: 'h1', mainAccountId: 'p1' }))
        expect(screen.queryByLabelText(/Build trade — /)).toBeNull()
    })

    it('the combined plan builds as one (plan: combined); a conflict is said; no setups yet — said per horizon', async () => {
        mentorService.previewFromHouse.mockResolvedValue({ setups: [], readiness: [], problems: ['too small for one share'] })
        render(<HouseSetupCards symbol="ACME" trade={TRADE} setups={SETUPS} />)
        fireEvent.click(screen.getAllByRole('button', { name: 'Build trade' })[1])
        fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '1' } })
        fireEvent.click(screen.getByRole('button', { name: 'Size it' }))
        await flush()
        expect(mentorService.previewFromHouse.mock.calls[0][0].plan).toBe('combined')
        expect(screen.getByText('too small for one share')).toBeTruthy()
        cleanup()
        render(<HouseSetupCards symbol="ACME" trade={TRADE} setups={{ ...SETUPS, combined: null, conflict: [{ side: 'long', ends_on: '2027-03-01' }, { side: 'short', ends_on: '2027-12-01' }] }} />)
        expect(screen.getByText(/point opposite ways .* so there is no combined plan/)).toBeTruthy()
        cleanup()
        render(<HouseSetupCards symbol="ACME" trade={TRADE} setups={null} />)
        expect(screen.getAllByText('No setup on it yet.')).toHaveLength(2)
    })
})

describe('networkView.utils', () => {
    it('a tile: the call as W / L, the reading in words; the months', () => {
        expect(tileOf({ heat: 0.5, p_win: 0.7, p_lose: 0.2, call: { side: 'up', size: 'small' } })).toMatchObject({ call: 'win', size: 'small' })
        expect(tileOf({ heat: -0.5, p_win: 0.1, p_lose: 0.6, call: { side: 'down', size: 'large' } }).call).toBe('lose')
        expect(tileOf(null)).toBe(null)
        expect(readingText({ p_win: 0.7, p_lose: 0.2, call: { side: 'up', size: 'small' } })).toBe('win 70% · lose 20% — called up small')
        expect(readingText(null)).toBe('no reading')
        // The ladder (backend sizes.js, §9b): every size, in percent of its own move where it has one; a big move marked.
        expect(readingText({ p_win: 0.55, p_lose: 0.35, ladder: { line: '55% up (50% by 10%+, 44% by 20%+) · 35% down (30% by 10%+, 25% by 20%+)' } }))
            .toBe('55% up (50% by 10%+, 44% by 20%+) · 35% down (30% by 10%+, 25% by 20%+)')
        expect(tileOf({ heat: 0.2, p_win: 0.55, p_lose: 0.35, big: true }).big).toBe(true)
        expect(tileOf({ heat: 0.2, p_win: 0.55, p_lose: 0.35 }).big).toBe(false)
        // The arrows above the odds: one per size whose chance is SIZE_AT or more, each way (semiconductors on dev).
        expect(sizeArrows({ ladder: { up: [0.547, 0.495, 0.437], down: [0.354, 0.301, 0.254] } })).toEqual({ up: 3, down: 1 })
        expect(sizeArrows({ ladder: { up: [0.2, 0.1, 0.05], down: [0.3, 0.2, 0.1] } })).toEqual({ up: 0, down: 0 })
        expect(sizeArrows({ p_win: 0.5 })).toBe(null)
        expect(spanText({ from: '2026-12-12', to: '2027-06-12' })).toBe('Dec 12, 2026 – Jun 12, 2027')
        expect(spanText(null)).toBe(null)
        expect(chartPath([{ week: '2026-12-05', near: { p_win: 0.5, p_lose: 0.2 }, far: null }, { week: '2026-12-12', near: { p_win: 0.6, p_lose: 0.1 }, far: { p_win: 0.4, p_lose: 0.3 } }]))
            .toEqual({ near: [{ on: '2026-12-05', p_win: 0.5, p_lose: 0.2 }, { on: '2026-12-12', p_win: 0.6, p_lose: 0.1 }], far: [{ on: '2026-12-12', p_win: 0.4, p_lose: 0.3 }] })
    })
    it('the map by sector: the sectors by name, their industries hottest first', () => {
        const g = networkBySector({ sectors: [{ code: 'S_60', name: 'Real Estate' }, { code: 'S_40', name: 'Financials' }],
            industries: [{ code: 'a', sector: 'S_40', heat: { heat: -0.2 } }, { code: 'b', sector: 'S_40', heat: { heat: 0.4 } }, { code: 'c', sector: 'S_60', heat: null }] })
        expect(g.map(x => [x.name, x.tiles.map(t => t.code)])).toEqual([['Financials', ['b', 'a']], ['Real Estate', ['c']]])
    })
    it('the diagonal, the horizon, a date set or assessed, the answers, a plan\'s odds', () => {
        expect(diagonalStyle(0.25)).toEqual({ '--fv-diag': '25%' })
        expect(diagonalStyle(3)).toEqual({ '--fv-diag': '100%' })
        expect([horizonText(3.6), horizonText(18), horizonText(null)]).toEqual(['3.6 months', '1.5 years', '—'])
        expect(datedText({ date: '2027-01-28', dated: 'set' })).toBe('Jan 28, 2027')
        expect(datedText({ date: '2027-06-30', dated: 'assessed' })).toBe('about Jun 30, 2027')
        expect(answersText({ answers: [{ label: 'Yes', p: 0.7, moves: 'up', size: 'small' }, { label: 'No', p: 0.3, moves: 'none' }] })).toBe('Yes 70% (up small) · No 30%')
        expect(planOddsText({ fill: null, win: 0.6, lose: 0.4 })).toBe('win 60% · lose 40%')
        expect(planOddsText(null)).toBe(null)
    })
})

describe('NetworkMap photos', () => {
    it('a tile shows its hand-picked photo, else the one the backend keeps for it, else none', () => {
        const heat = { p_win: 0.5, p_lose: 0.3, call: null }
        const net = { status: 'ok', data: { week: '2026-12-12', window: 'near', house: [], sectors: [], industries: [],
            indices: [{ code: 'M_SPY', name: 'S&P 500', symbol: 'SPY', heat, photo: '/api/photos/M_SPY' }],
            themes: [{ code: 'T_satellite_broadband', name: 'Satellite broadband', heat, photo: null }, { code: 'T_new_thing', name: 'A new thing', heat, photo: null }] } }
        const { container } = render(<NetworkMap net={net} onRetry={() => {}} onPick={() => {}} />)
        const bg = (code) => container.querySelector(`[data-code="${code}"]`).style.getPropertyValue('--fm-photo')
        expect(bg('M_SPY')).toBe('url(/api/photos/M_SPY)')
        expect(bg('T_satellite_broadband')).toBe('url(/heatmap/T_satellite_broadband.webp)')
        expect(bg('T_new_thing')).toBe('')
    })
})

describe('the list rows say what to do NOW (Roy 2026-12-14, SPCX: the row said BUY, its page "wait")', () => {
    afterEach(cleanup)
    it('labels: buy now only when the way in is open; a wait says which way and from when', () => {
        expect(nowLabel({ verdict: 'buy', now: { act: 'buy' } })).toBe('Buy now')
        expect(nowLabel({ verdict: 'buy', now: { act: 'wait', for: 'horizon', until: '2027-12-12' } })).toBe('Wait')
        expect(nowLabel({ verdict: 'buy', now: { act: 'in' } })).toBe('In')
        expect(nowLabel({ verdict: 'buy' })).toBe(nowLabel({ verdict: 'buy', now: null }))
        expect(nowClass({ verdict: 'buy', now: { act: 'wait' } })).toBe('hold')
        expect(nowClass({ verdict: 'sell', now: { act: 'sell' } })).toBe('sell')
        expect(nowTitle({ verdict: 'buy', now: { act: 'wait', for: 'price', price: 90 } })).toBe('We would buy at about $90 — not yet')
        expect(nowTitle({ verdict: 'buy', now: { act: 'wait', for: 'entry' } })).toBe('We would buy — no good entry yet')
        expect(nowTitle({ verdict: 'buy', now: { act: 'buy' } })).toBeUndefined()
    })
    it('SPCX\'s long-term row reads Wait, not Buy', () => {
        const list = { status: 'ok', data: [{ symbol: 'SPCX', term: 'long_term', verdict: 'buy', ends_on: '2028-12-12', horizons: [{ verdict: 'buy', ends_on: '2028-12-12', months: 24, fill: 1, pt: 257, implied_pct: 77.5, odds: 0.65, now: { act: 'wait', for: 'horizon', until: '2027-12-12' } }] }] }
        render(<TheList list={list} term="long_term" onRetry={() => {}} onPick={() => {}} />)
        const row = screen.getByRole('list', { name: 'Long term' })
        expect(within(row).getByText('Wait')).toBeTruthy()
        expect(within(row).queryByText(/^Buy/)).toBeNull()
    })
})
