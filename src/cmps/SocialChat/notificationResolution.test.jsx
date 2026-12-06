import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { readResolution } from './cardResolution.js'
import { QueueReadyBubble, EntryConfirmBubble } from './ChatWindow.jsx'
import { eventBus, OPEN_QUEUED_LIST, SETUP_CONFIRM_OPEN, ENTRY_CONFIRM_OPEN, ENTRY_CONFIRM_DISMISS } from '../../services/event-bus.service.js'

vi.mock('../../services/manual/manual.service.remote', () => ({ manualService: {} }))


// readResolution is the ONE resolution read shared by every card: top-level `status` is the
// source of truth; legacy `payload.resolved` / `dismissed` are a fallback so old history collapses.
describe('readResolution', () => {
    it('reads the unified top-level status first', () => {
        expect(readResolution({ status: 'done', resolveOutcome: 'confirmed' })).toEqual({ resolved: true, status: 'done', outcome: 'confirmed', note: null })
        expect(readResolution({ status: 'dismissed', resolveOutcome: null })).toEqual({ resolved: true, status: 'dismissed', outcome: null, note: null })
    })

    it('carries the resolver\u2019s note — what the work DID — alongside the outcome', () => {
        expect(readResolution({ status: 'done', resolveOutcome: 'revised', resolveNote: 'Re-modelled — PT 85 → 92' }))
            .toEqual({ resolved: true, status: 'done', outcome: 'revised', note: 'Re-modelled — PT 85 → 92' })
    })

    it('falls back to legacy payload.resolved (portfolio review)', () => {
        expect(readResolution({ payload: { resolved: true, outcome: 'updated' } })).toEqual({ resolved: true, status: 'done', outcome: 'updated', note: null })
        expect(readResolution({ payload: { resolved: true, outcome: 'dismissed' } })).toEqual({ resolved: true, status: 'dismissed', outcome: 'dismissed', note: null })
    })

    it('falls back to legacy dismissed flag', () => {
        expect(readResolution({ dismissed: true, dismissOutcome: 'editing' })).toEqual({ resolved: true, status: 'dismissed', outcome: 'editing', note: null })
    })

    it('is unresolved when nothing is set (a fresh pending card)', () => {
        expect(readResolution({ status: 'pending' })).toEqual({ resolved: false, status: null, outcome: null, note: null })
        expect(readResolution({})).toEqual({ resolved: false, status: null, outcome: null, note: null })
    })

    it('an OPENED card is still unresolved — that is the whole rule', () => {
        // "I opened it and got distracted" must read as outstanding. If this ever returns
        // resolved:true, every actionable card silently dies on navigation again.
        expect(readResolution({ status: 'pending', resolveOutcome: 'opened' }))
            .toEqual({ resolved: false, status: null, outcome: null, note: null })
    })

    it('superseded is terminal — a fresher card replaced this one', () => {
        // Without this the backend retires the old card and the client keeps rendering it, so the
        // one-live-ask-per-entity guarantee breaks exactly where the user can see it.
        expect(readResolution({ status: 'superseded', resolveOutcome: 'superseded' }))
            .toEqual({ resolved: true, status: 'superseded', outcome: 'superseded', note: null })
    })
})

// THE RULE, tested on the shell rather than on any one card — because the shell is where it now
// lives. A bubble supplies only the side effect; it cannot opt itself out.
describe('the stays-alive rule', () => {
    afterEach(cleanup)
    // (The old coverage cards were this example until they were deleted with the old coverage, 2026-12-06; an entry to
    // confirm asks for work — the order.)
    const base = {
        id: 'm1', type: 'entry_confirm', content: 'ZTS entry triggered.',
        payload: { kind: 'idea', ideaId: 'i1', asset: 'ZTS' },
    }

    it('a WORK card stays pending when opened, and shows that it is still owed', async () => {
        const onResolve = vi.fn()
        render(<EntryConfirmBubble
            msg={{ ...base, actions: { primary: { label: 'Confirm entry', resolvesOn: 'work' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Confirm entry'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'pending', outcome: 'opened' })

        // and once that lands, the card is still there — touched, not gone
        cleanup()
        render(<EntryConfirmBubble
            msg={{ ...base, status: 'pending', resolveOutcome: 'opened',
                   actions: { primary: { label: 'Confirm entry', resolvesOn: 'work' }, dismiss: true } }}
            onResolve={vi.fn()} onClose={vi.fn()} />)
        expect(screen.getByText('Confirm entry')).toBeTruthy()
        expect(screen.getByText(/still waiting on you/i)).toBeTruthy()
    })

    it('a card with no resolvesOn (legacy history) is treated as WORK', () => {
        const onResolve = vi.fn()
        render(<EntryConfirmBubble
            msg={{ ...base, actions: { primary: { label: 'Confirm entry' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Confirm entry'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'pending', outcome: 'opened' })
    })

    it('Dismiss is still a real resolution — the user said no', () => {
        const onResolve = vi.fn()
        render(<EntryConfirmBubble
            msg={{ ...base, actions: { primary: { label: 'Confirm entry' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Dismiss'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'dismissed', outcome: 'dismissed' })
    })
})

// The market-open nudge is the ONE card the shell closes on open, and the only one that can be:
// it points at a batch, so it carries no entity for a write to resolve it through.
describe('QueueReadyBubble', () => {
    beforeEach(() => vi.spyOn(eventBus, 'emit'))
    afterEach(() => { vi.restoreAllMocks(); cleanup() })

    const msg = {
        id: 'm3', type: 'queue_ready',
        content: 'The market is open — 2 items — MU, AAPL are waiting on you.',
        payload: { count: 2, assets: ['MU', 'AAPL'], staleHours: null },
        actions: { primary: { label: 'Open the list', resolvesOn: 'open' }, dismiss: true },
    }

    it('opening the list RESOLVES the card — the ask was "go look", and you looked', () => {
        const onResolve = vi.fn(), onClose = vi.fn()
        render(<QueueReadyBubble msg={msg} onClose={onClose} onResolve={onResolve} />)

        fireEvent.click(screen.getByText('Open the list'))

        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_QUEUED_LIST, {})
        expect(onResolve).toHaveBeenCalledWith('m3', { status: 'done', outcome: 'opened' })
        expect(onClose).toHaveBeenCalled()
    })

    it('collapses to a chip naming the batch, and the chip still opens the list', () => {
        render(<QueueReadyBubble msg={{ ...msg, status: 'done', resolveOutcome: 'opened' }}
            onClose={vi.fn()} onResolve={vi.fn()} />)

        expect(screen.getByText(/Opened.*2 items/)).toBeTruthy()
        expect(screen.queryByText('Dismiss')).toBeNull()

        // The list is the standing answer to "what is waiting on me" — the chip keeps pointing at it.
        fireEvent.click(screen.getByText(/Opened/))
        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_QUEUED_LIST, {})
    })
})

describe('EntryConfirmBubble', () => {
    beforeEach(() => vi.spyOn(eventBus, 'emit'))
    afterEach(() => { vi.restoreAllMocks(); cleanup() })

    const ideaMsg = {
        id: 'm4', type: 'entry_confirm', content: 'SPY entry triggered.',
        payload: { kind: 'idea', ideaId: 'i1', asset: 'SPY' },
        actions: { primary: { label: 'Confirm entry' }, dismiss: true },
    }

    it('an idea opens the order confirm; Dismiss parks it back', () => {
        const onResolve = vi.fn()
        render(<EntryConfirmBubble msg={ideaMsg} onClose={vi.fn()} onResolve={onResolve} />)

        fireEvent.click(screen.getByText('Dismiss'))
        expect(onResolve).toHaveBeenCalledWith('m4', { status: 'dismissed', outcome: 'dismissed' })
        expect(eventBus.emit).toHaveBeenCalledWith(ENTRY_CONFIRM_DISMISS, { ideaId: 'i1' })
    })

    it('an idea primary routes to the order confirm', () => {
        render(<EntryConfirmBubble msg={ideaMsg} onClose={vi.fn()} onResolve={vi.fn()} />)

        fireEvent.click(screen.getByText('Confirm entry'))
        expect(eventBus.emit).toHaveBeenCalledWith(ENTRY_CONFIRM_OPEN, { ideaId: 'i1' })
    })

    it('a setup still offers its primary, which opens the setup confirm', () => {
        const msg = { ...ideaMsg, payload: { kind: 'setup', setupId: 's1', asset: 'SPY' } }
        render(<EntryConfirmBubble msg={msg} onClose={vi.fn()} onResolve={vi.fn()} />)

        fireEvent.click(screen.getByText('Confirm entry'))
        expect(eventBus.emit).toHaveBeenCalledWith(SETUP_CONFIRM_OPEN, { setupId: 's1' })
    })
})
