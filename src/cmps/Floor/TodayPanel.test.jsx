import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { TodayPanel, TODAY_PANEL_ID } from './TodayPanel.jsx'
import { TodayButton } from '../ChatTimeline/TodayButton.jsx'
import { openPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { forecastService } from '../../services/forecast/forecast.service.remote.js'
import { _resetTodayCache } from '../../customHooks/useTodayList.js'
import { eventBus, OPEN_TODAY_LIST } from '../../services/event-bus.service'
import { verdictText, priceText, oddsText, planText, planOddsText, stateText, titleText, isUnseen, SEEN_KEY } from './today.utils.js'

// Today's list (docs/design/today-list.md §5, §8 4): the window's rows, the chat header's pulsing button, the words.

vi.mock('../../services/forecast/forecast.service.remote.js', () => ({ forecastService: { getToday: vi.fn(), markTodaySeen: vi.fn() } }))

const PICK = { rank: 1, symbol: 'COHR', name: 'Coherent Corp.', line: 'The report decides the AI-optics story, and the shares are near where we want to buy.',
    verdict: 'buy', ends_on: '2027-02-10', price: 238.95, pt: 331.63, gain_pct: 38.8, odds: 0.7,
    plans: [{ label: 'a pullback', way: 'limit', entry: 223.66, stop: 169.68, target: 331.63, fill: 0.65, target_first: 0.48, state: 'waiting' }] }
const LIST = { date: '2026-12-08', made_at: '2026-12-08T10:20:00Z', none_why: null, picks: [PICK] }
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })

beforeEach(() => { _resetTodayCache(); localStorage.removeItem(SEEN_KEY); forecastService.getToday.mockResolvedValue(LIST) })
afterEach(() => { cleanup(); closePanel(); vi.clearAllMocks() })

describe('today.utils', () => {
    it('the row in words: verdict and until when, price → target, the odds, the plan and its odds, its state', () => {
        expect(verdictText(PICK)).toBe('BUY · until Feb 10, 2027')
        expect(priceText(PICK)).toBe('$239 → $332 (+38.8%)')
        expect(oddsText(PICK)).toBe('70% chance it gets there')
        expect(planText(PICK.plans[0], 'buy')).toBe('Buy at about $224 or lower · stop $170 · target $332')
        expect(planText({ way: 'break', entry: 4.75, stop: 5.03, target: 4.33 }, 'sell')).toBe('Sell short on a daily close below $4.75 · stop $5.03 · target $4.33')
        expect(planOddsText(PICK.plans[0])).toBe('65% it fills · 48% it reaches the target first')
        expect(stateText('armed')).toBe('Order working')
        expect(titleText(LIST)).toBe('1 company for today')
        expect(titleText({ ...LIST, picks: [] })).toBe('Nothing for today')
    })
    it('unseen: a list with picks whose day was not opened', () => {
        expect(isUnseen(LIST, null)).toBe(true)
        expect(isUnseen(LIST, '2026-12-08')).toBe(false)
        expect(isUnseen({ ...LIST, picks: [] }, null)).toBe(false)
        expect(isUnseen({ date: null, picks: [] }, null)).toBe(false)
    })
})

describe('TodayPanel', () => {
    it('opened: each company with its numbers, the line and the plan; a row opens the company', async () => {
        const onCompany = vi.fn()
        render(<TodayPanel onCompany={onCompany} />)
        act(() => openPanel(TODAY_PANEL_ID))
        await flush()
        expect(screen.getByText('1 company for today')).toBeTruthy()
        expect(screen.getByText('Coherent Corp.')).toBeTruthy()
        expect(screen.getByText('70% chance it gets there')).toBeTruthy()
        expect(screen.getByText(PICK.line)).toBeTruthy()
        expect(screen.getByText('65% it fills · 48% it reaches the target first · Waiting for its moment')).toBeTruthy()
        fireEvent.click(screen.getByText(PICK.line))
        expect(onCompany).toHaveBeenCalledWith('COHR')
        expect(localStorage.getItem(SEEN_KEY)).toBe('2026-12-08')
        await flush()
        expect(forecastService.markTodaySeen).toHaveBeenCalledWith('2026-12-08')
        expect(forecastService.markTodaySeen).toHaveBeenCalledTimes(1)
    })
    it('a pick whose trade changed since the list was made says it is under review', async () => {
        forecastService.getToday.mockResolvedValue({ ...LIST, picks: [{ ...PICK, under_review: true }] })
        render(<TodayPanel onCompany={() => {}} />)
        act(() => openPanel(TODAY_PANEL_ID))
        await flush()
        expect(screen.getByRole('status').textContent).toMatch(/Under review — the house changed its view on this name/)
    })
    it('an empty day says why', async () => {
        forecastService.getToday.mockResolvedValue({ ...LIST, picks: [], none_why: 'Nothing is near its moment.' })
        render(<TodayPanel />)
        act(() => openPanel(TODAY_PANEL_ID))
        await flush()
        expect(screen.getByText('Nothing is near its moment.')).toBeTruthy()
    })
})

describe('TodayButton', () => {
    it('pulses until the day\'s list is opened, and opens it', async () => {
        const opened = vi.fn()
        const off = eventBus.on(OPEN_TODAY_LIST, opened)
        render(<TodayButton />)
        await flush()
        const btn = screen.getByRole('button', { name: /For today/ })
        expect(btn.className).toContain('is-new')
        fireEvent.click(btn)
        expect(opened).toHaveBeenCalled()
        act(() => { localStorage.setItem(SEEN_KEY, '2026-12-08'); window.dispatchEvent(new Event('today-list-seen')) })
        expect(screen.getByRole('button', { name: /For today/ }).className).not.toContain('is-new')
        off()
    })
    it('no pulse when the list was opened on another device (the account says seen)', async () => {
        forecastService.getToday.mockResolvedValue({ ...LIST, seen: true })
        render(<TodayButton />)
        await flush()
        expect(screen.getByRole('button', { name: /For today/ }).className).not.toContain('is-new')
    })
    it('hidden before the first list', async () => {
        forecastService.getToday.mockResolvedValue({ date: null, picks: [] })
        render(<TodayButton />)
        await flush()
        expect(screen.queryByRole('button', { name: /For today/ })).toBeNull()
    })
})

describe('useTodayList — one poll for every reader', () => {
    it('runs while any reader is mounted, and stops with the last', async () => {
        const { _polling } = await import('../../customHooks/useTodayList.js')
        const a = render(<TodayButton />)
        const b = render(<TodayButton />)
        await flush()
        expect(_polling()).toBe(true)
        a.unmount()
        expect(_polling()).toBe(true)
        b.unmount()
        expect(_polling()).toBe(false)
    })
})
