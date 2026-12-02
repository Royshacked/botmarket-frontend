import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'

vi.mock('../MentorSurface/MentorTradeChart.jsx', () => ({ MentorTradeChart: ({ setup }) => <div data-testid="trade-chart" data-symbol={setup?.asset} /> }))
vi.mock('../MentorSurface/mentorSurface.utils.js', () => ({ tradeChartSetup: (state) => (state?.draft ? { asset: state.draft.asset } : null) }))

const { BuildSummary, BuildBar } = await import('./BuildSummary.jsx')
const { barBuild, ageMinutes, STALE_MIN } = await import('./buildSummary.utils.js')

// A build's summary above the prompt box (modes-and-builders.md step 6): Confirm / Change / Dismiss; Recheck when stale.

const build = (over = {}) => ({ id: 'b1', status: 'ready', title: 'AMD trade', since: 1, readyAt: Date.now() - 5 * 60_000, ...over })
const rows = [{ seq: 4, agent: 'mentor', role: 'assistant', content: 'A pullback entry at $436.87, stop $393.18.', ref: { build: 'b1' } }]
const sessionWith = (b, over = {}) => ({
    rows, agentState: { mentor: { draft: { asset: 'AMD' }, build: b } },
    commit: vi.fn(async () => ({ ok: true, result: {} })), reworkBuild: vi.fn(async () => ({ ok: true })), ...over,
})
const accounts = [{ id: 'p1', broker: 'paper' }]

afterEach(cleanup)

describe('the bar', () => {
    it('is about a ready build first, else a failed one; the age is minutes since ready', () => {
        expect(barBuild({ mentor: { build: build() } }, 'mentor').agent).toBe('mentor')
        expect(barBuild({ mentor: { build: build({ status: 'building' }) } }, 'mentor')).toBe(null)
        expect(barBuild({ portfolio: { build: build({ status: 'failed' }) }, mentor: { build: build() } }, 'mentor').agent).toBe('mentor')
        expect(ageMinutes({ readyAt: 1_000_000 }, 1_000_000 + 45 * 60_000)).toBe(45)
    })
    it('a declined build (no trade) says why, with Change and Dismiss (step 10)', () => {
        const onChange = vi.fn(), onDrop = vi.fn()
        render(<BuildBar agent="mentor" build={build({ status: 'declined', reason: 'the chart favors the short side' })} onChange={onChange} onDrop={onDrop} />)
        expect(screen.getByText('No trade on AMD — the chart favors the short side')).toBeTruthy()
        fireEvent.click(screen.getByText('Change'))
        fireEvent.change(screen.getByLabelText('The change'), { target: { value: 'build the long anyway' } })
        fireEvent.click(screen.getByText('Rebuild'))
        expect(onChange).toHaveBeenCalledWith('build the long anyway')
        fireEvent.click(screen.getByText('Dismiss'))
        expect(onDrop).toHaveBeenCalled()
        expect(barBuild({ mentor: { build: build({ status: 'declined' }) } }, 'mentor').agent).toBe('mentor')
    })

    // The TSLA prod build (2026-11-21): the analyst's PASS read "no trade on coverage".
    it("the analyst's declined build is a PASS — said as one, never as no trade", () => {
        render(<BuildBar agent="analyst" build={build({ status: 'declined', title: 'TSLA coverage', reason: "I can't defend a price target" })} onChange={vi.fn()} onDrop={vi.fn()} />)
        expect(screen.getByText("TSLA coverage: the analyst passed — I can't defend a price target")).toBeTruthy()
        expect(screen.queryByText(/no trade/i)).toBe(null)
    })

    // The Forecast mode (forecast-questions.md, 2026-11-29): its "nothing to build" is NOT BUILT — Dismiss only, no Change.
    it('a forecast build not built says why, with Dismiss only', () => {
        const onDrop = vi.fn()
        render(<BuildBar agent="forecast" build={build({ status: 'declined', title: '"Will semis beat the S&P?"', reason: 'it asks whether an industry beats the market.' })} onChange={vi.fn()} onDrop={onDrop} />)
        expect(screen.getByText('"Will semis beat the S&P?" was not built — it asks whether an industry beats the market.')).toBeTruthy()
        expect(screen.queryByText('Change')).toBe(null)
        fireEvent.click(screen.getByText('Dismiss'))
        expect(onDrop).toHaveBeenCalled()
    })

    it('a failed build offers Retry', () => {
        const onRetry = vi.fn()
        render(<BuildBar agent="mentor" build={build({ status: 'failed' })} onRetry={onRetry} />)
        fireEvent.click(screen.getByText('Retry'))
        expect(onRetry).toHaveBeenCalled()
    })
})

describe('the summary', () => {
    it("shows the builder's reasoning and the live chart; Confirm saves and arms the trade", async () => {
        const session = sessionWith(build())
        const onClose = vi.fn()
        render(<BuildSummary agent="mentor" build={build()} session={session} accounts={accounts} mainAccountId="p1" onClose={onClose} />)
        expect(screen.getByText(/A pullback entry at \$436\.87/)).toBeTruthy()
        expect(screen.getByTestId('trade-chart').dataset.symbol).toBe('AMD')
        await act(async () => { fireEvent.click(screen.getByText('Confirm — save and arm')) })
        expect(session.commit).toHaveBeenCalledWith('mentor', 'generateArmed', { accounts, mainAccountId: 'p1' })
        expect(onClose).toHaveBeenCalled()
    })

    it("a forecast build: its summary is the build's reply; Confirm puts it into the forecast (generate); no Change, never rechecked", async () => {
        const old = build({ title: '"Will the US go into recession in 2027?"', readyAt: Date.now() - (STALE_MIN + 15) * 60_000 })
        const session = { rows: [{ seq: 7, agent: 'forecast', role: 'assistant', content: 'The house would track it: recession in 2027, 35%.', ref: { build: 'b1' } }],
            agentState: { forecast: { draft: { question: 'x' }, build: old } }, commit: vi.fn(async () => ({ ok: true, result: {} })), reworkBuild: vi.fn() }
        render(<BuildSummary agent="forecast" build={old} session={session} accounts={accounts} />)
        expect(screen.getByText(/recession in 2027, 35%/)).toBeTruthy()
        expect(screen.queryByText('Change')).toBe(null)
        expect(screen.queryByText('Recheck it')).toBe(null)
        await act(async () => { fireEvent.click(screen.getByText('Confirm — into the forecast')) })
        expect(session.commit).toHaveBeenCalledWith('forecast', 'generate', { accounts, mainAccountId: undefined })
    })

    it('a forecast build ANSWERED from what the house tracks: its summary, and Done only — no Confirm, no Dismiss dialog', async () => {
        const b = build({ title: '"Will the Fed hike in January?"' })
        const session = { rows: [{ seq: 8, agent: 'forecast', role: 'assistant', content: '**The house already tracks this.** Nothing was built — your weekly question is kept.', ref: { build: 'b1' } }],
            agentState: { forecast: { draft: { kind: 'answer', verdict: 'same' }, build: b } }, commit: vi.fn(async () => ({ ok: true, result: {} })), reworkBuild: vi.fn() }
        render(<BuildSummary agent="forecast" build={b} session={session} accounts={accounts} />)
        expect(screen.getByText(/The house already tracks this/)).toBeTruthy()
        expect(screen.queryByText('Confirm — into the forecast')).toBe(null)
        expect(screen.queryByText('Dismiss')).toBe(null)
        await act(async () => { fireEvent.click(screen.getByText('Done')) })
        expect(session.commit).toHaveBeenCalledWith('forecast', 'discard')
    })

    it('Change sends the build back with the words; Dismiss asks first, then discards', async () => {
        const session = sessionWith(build())
        render(<BuildSummary agent="mentor" build={build()} session={session} accounts={accounts} />)
        fireEvent.click(screen.getByText('Change'))
        fireEvent.change(screen.getByLabelText('The change'), { target: { value: 'only scenario A' } })
        await act(async () => { fireEvent.click(screen.getByText('Rebuild it')) })
        expect(session.reworkBuild).toHaveBeenCalledWith('mentor', 'change', 'only scenario A')
        cleanup()
        render(<BuildSummary agent="mentor" build={build()} session={session} accounts={accounts} />)
        fireEvent.click(screen.getByText('Dismiss'))
        expect(session.commit).not.toHaveBeenCalled()
        await act(async () => { fireEvent.click(screen.getByText('Dismiss it')) })
        expect(session.commit).toHaveBeenCalledWith('mentor', 'discard')
    })

    it(`a summary older than ${STALE_MIN} min is rechecked first — Confirm as is stays possible (M14)`, async () => {
        const old = build({ readyAt: Date.now() - (STALE_MIN + 15) * 60_000 })
        const session = sessionWith(old)
        render(<BuildSummary agent="mentor" build={old} session={session} accounts={accounts} />)
        expect(screen.getByText(/prices move/)).toBeTruthy()
        await act(async () => { fireEvent.click(screen.getByText('Recheck it')) })
        expect(session.reworkBuild).toHaveBeenCalledWith('mentor', 'recheck')
        expect(screen.getByText('Confirm as is')).toBeTruthy()
    })

    it('a refused Confirm says why', async () => {
        const session = sessionWith(build(), { commit: vi.fn(async () => ({ ok: false, message: 'Mark an account first' })) })
        const onError = vi.fn()
        render(<BuildSummary agent="mentor" build={build()} session={session} accounts={[]} onError={onError} />)
        await act(async () => { fireEvent.click(screen.getByText('Confirm — save and arm')) })
        expect(onError).toHaveBeenCalledWith('Mark an account first')
    })

    it("a book's REVIEW is confirmed with Accept (step 9, M11)", async () => {
        const b = build({ title: 'Growth review' })
        const session = { rows: [], agentState: { portfolio: { reviewMode: true, reviewed: true, build: b } }, commit: vi.fn(async () => ({ ok: true })), reworkBuild: vi.fn() }
        render(<BuildSummary agent="portfolio" build={b} session={session} accounts={accounts} />)
        await act(async () => { fireEvent.click(screen.getByText('Accept the review')) })
        expect(session.commit).toHaveBeenCalledWith('portfolio', 'accept', { accounts, mainAccountId: undefined })
    })

    it("a book's Confirm is Generate — no chart", async () => {
        const b = build({ title: 'Growth book' })
        const session = { rows: [], agentState: { portfolio: { build: b } }, commit: vi.fn(async () => ({ ok: true })), reworkBuild: vi.fn() }
        render(<BuildSummary agent="portfolio" build={b} session={session} accounts={accounts} />)
        expect(screen.queryByTestId('trade-chart')).toBe(null)
        await act(async () => { fireEvent.click(screen.getByText('Confirm')) })
        expect(session.commit).toHaveBeenCalledWith('portfolio', 'generate', { accounts, mainAccountId: undefined })
    })
})

// A thesis reopened for revision runs as a build (Roy, 2026-11-21): its Confirm saves over the thesis ('update'), never
// initiates — initiating a covered name is refused ('not_new').
describe('the analyst\'s Confirm', () => {
    it('updates a revised thesis, initiates a new one', async () => {
        const { confirmAction } = await import('./buildSummary.utils.js')
        expect(confirmAction('analyst', { editing: { kind: 'coverage', entityId: 'cov_NVDA_1' } })).toBe('update')
        expect(confirmAction('analyst', { draft: { symbol: 'AMD' } })).toBe('generate')
        expect(confirmAction('mentor', { editing: { kind: 'setup' } })).toBe('generateArmed')
    })
})
