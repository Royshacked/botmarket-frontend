import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const answer = vi.fn()
vi.mock('../../services/manual/manual.service.remote', () => ({ manualService: {} }))
vi.mock('../../services/portfolio/portfolio.service.remote', () => ({ portfolioService: { answerTranche: (...a) => answer(...a) } }))

import { PortfolioTrancheBubble, trancheOutcome } from './ChatWindow.jsx'

// A book's next tranche is due (atlas-on-network.md 6d, M5): Confirm places its entries, Wait puts it off a week —
// a code card, no model turn (Roy 2026-12-02). A crisis flag pauses it: said in the heading, the user still decides.
const msg = (payload = {}) => ({
    id: 'm1', type: 'portfolio_tranche',
    content: 'Tranche 2 of 3 for "Core" is due: VOO ×30, IEF ×10. Confirm to place these entries, or wait a week.',
    actions: { primary: { label: 'Confirm entries' }, dismiss: true },
    payload: { portfolioId: 'p1', portfolioName: 'Core', n: 2, of: 3, entries: [{ asset: 'VOO', quantity: 30 }], paused: null, ...payload },
})

describe('PortfolioTrancheBubble', () => {
    afterEach(() => { cleanup(); answer.mockReset() })

    it('Confirm places the tranche and closes the card as placed', async () => {
        answer.mockResolvedValue({ ok: true, placed: ['VOO', 'IEF'], queued: [], failed: [] })
        const onResolve = vi.fn()
        render(<PortfolioTrancheBubble msg={msg()} onResolve={onResolve} />)
        expect(screen.getAllByText(/Tranche 2 of 3/).length).toBeGreaterThan(0)
        fireEvent.click(screen.getByText('Confirm entries'))
        await waitFor(() => expect(answer).toHaveBeenCalledWith('p1', 2, 'confirm'))
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith('m1', { status: 'done', outcome: 'confirmed' }))
    })

    it('Wait puts it off; a paused tranche says so in its heading', async () => {
        answer.mockResolvedValue({ ok: true })
        const onResolve = vi.fn()
        render(<PortfolioTrancheBubble msg={msg({ paused: [{ line: 'US small caps 32%' }] })} onResolve={onResolve} />)
        expect(screen.getByText(/paused — crisis flag/)).toBeTruthy()
        fireEvent.click(screen.getByText('Wait a week'))
        await waitFor(() => expect(answer).toHaveBeenCalledWith('p1', 2, 'wait'))
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith('m1', { status: 'done', outcome: 'waiting' }))
    })

    it('a refusal keeps the card standing, with the server\'s reason', async () => {
        answer.mockRejectedValue({ response: { data: { error: 'This tranche is not waiting on you' } } })
        const onResolve = vi.fn()
        render(<PortfolioTrancheBubble msg={msg()} onResolve={onResolve} />)
        fireEvent.click(screen.getByText('Confirm entries'))
        await waitFor(() => expect(screen.getByText(/This tranche is not waiting on you/)).toBeTruthy())
        expect(onResolve).not.toHaveBeenCalledWith('m1', expect.objectContaining({ status: 'done' }))
    })

    it('the chip says what the Confirm did — placed, queued for the open, partly refused, or nothing left to buy', () => {
        expect(trancheOutcome({ placed: ['VOO'], queued: [], failed: [] })).toBe('confirmed')
        expect(trancheOutcome({ placed: [], queued: ['VOO'], failed: [] })).toBe('queued')
        expect(trancheOutcome({ placed: ['VOO'], queued: [], failed: [{ asset: 'IEF' }] })).toBe('partial')
        expect(trancheOutcome({ placed: [], queued: [], failed: [], skipped: ['VOO'] })).toBe('nothing')
    })
})
