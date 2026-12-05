import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { readResolution } from './cardResolution.js'
import { CoverageEventBubble, CoverageRefreshedBubble, QueueReadyBubble, EntryConfirmBubble } from './ChatWindow.jsx'
import { eventBus, OPEN_COVERAGE, PORTFOLIO_REVIEW, OPEN_QUEUED_LIST, SETUP_CONFIRM_OPEN, ENTRY_CONFIRM_OPEN, ENTRY_CONFIRM_DISMISS } from '../../services/event-bus.service.js'

vi.mock('../../services/manual/manual.service.remote', () => ({ manualService: {} }))

// The Floor (the default design) is where an old coverage card's company page lives; a test of another design says so.
beforeEach(() => document.documentElement.setAttribute('data-design', 'floor'))
afterEach(() => document.documentElement.removeAttribute('data-design'))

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
    // (A coverage verdict card was this example until the old coverage ended, 2026-12-05; a refresh raised mid-review
    // still asks for work — the review.)
    const base = {
        id: 'm1', type: 'coverage_refreshed', content: 'Fresh research on ZTS is ready.',
        payload: { kind: 'coverage', symbol: 'ZTS', coverageId: 'cov1', portfolioId: 'pf1', ok: true },
    }

    it('a WORK card stays pending when opened, and shows that it is still owed', async () => {
        const onResolve = vi.fn()
        render(<CoverageRefreshedBubble
            msg={{ ...base, actions: { primary: { label: 'Resume review', resolvesOn: 'work' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Resume review'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'pending', outcome: 'opened' })

        // and once that lands, the card is still there — touched, not gone
        cleanup()
        render(<CoverageRefreshedBubble
            msg={{ ...base, status: 'pending', resolveOutcome: 'opened',
                   actions: { primary: { label: 'Resume review', resolvesOn: 'work' }, dismiss: true } }}
            onResolve={vi.fn()} onClose={vi.fn()} />)
        expect(screen.getByText('Resume review')).toBeTruthy()
        expect(screen.getByText(/still waiting on you/i)).toBeTruthy()
    })

    it('a card with no resolvesOn (legacy history) is treated as WORK', () => {
        const onResolve = vi.fn()
        render(<CoverageRefreshedBubble
            msg={{ ...base, actions: { primary: { label: 'Resume review' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Resume review'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'pending', outcome: 'opened' })
    })

    it('Dismiss is still a real resolution — the user said no', () => {
        const onResolve = vi.fn()
        render(<CoverageRefreshedBubble
            msg={{ ...base, actions: { primary: { label: 'Resume review' }, dismiss: true } }}
            onResolve={onResolve} onClose={vi.fn()} />)

        fireEvent.click(screen.getByText('Dismiss'))
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'dismissed', outcome: 'dismissed' })
    })
})

describe('CoverageEventBubble', () => {
    beforeEach(() => vi.spyOn(eventBus, 'emit'))
    afterEach(() => { vi.restoreAllMocks(); cleanup() })

    const msg = {
        id: 'm1', type: 'coverage_event', content: 'NVDA reached our price target.',
        payload: { kind: 'coverage', symbol: 'NVDA', coverageId: 'cov1', state: 'target_hit' },
    }

    // THE OLD COVERAGE ENDED (2026-12-05, prometheus-company-layer.md §11): a verdict card asked for a revision no
    // write can answer any more. Its button READS the company in the Forecast view, and opening it completes the card.
    it('primary "Open company" reads the company — and opening it completes the card', () => {
        const onResolve = vi.fn(), onClose = vi.fn()
        render(<CoverageEventBubble msg={msg} onClose={onClose} onResolve={onResolve} />)

        fireEvent.click(screen.getByText('Open company'))

        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_COVERAGE, { coverageId: 'cov1', symbol: 'NVDA' })
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'done', outcome: 'opened' })
        expect(onClose).toHaveBeenCalled()
    })

    it('collapses to a chip once resolved, dropping the actions', () => {
        render(<CoverageEventBubble msg={{ ...msg, status: 'done', resolveOutcome: 'opened' }} onResolve={vi.fn()} />)
        expect(screen.getByText(/Opened/)).toBeTruthy()
        expect(screen.queryByText('Revise thesis')).toBeNull()
    })

    it('on another design there is no company page: the press asks MainPage (which says so) and the card stays open', () => {
        document.documentElement.removeAttribute('data-design')
        const onResolve = vi.fn()
        render(<CoverageEventBubble msg={msg} onClose={vi.fn()} onResolve={onResolve} />)
        fireEvent.click(screen.getByText('Open company'))
        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_COVERAGE, { coverageId: 'cov1', symbol: 'NVDA' })
        expect(onResolve).toHaveBeenCalledWith('m1', { status: 'pending', outcome: 'opened' })
    })

    it('an old card opened before it closed on open is not "still waiting on you" (2026-12-05)', () => {
        render(<CoverageEventBubble msg={{ ...msg, status: 'pending', resolveOutcome: 'opened' }} onResolve={vi.fn()} />)
        expect(screen.getByText('Open company')).toBeTruthy()
        expect(screen.queryByText(/still waiting on you/i)).toBeNull()
    })

    // A card posted with "Open coverage" or "Revise thesis" says what its button does NOW.
    it('a card posted with its own label says what the button does now', () => {
        const stored = { ...msg, actions: { primary: { label: 'Open coverage', resolvesOn: 'work' }, dismiss: true } }
        render(<CoverageEventBubble msg={stored} onClose={vi.fn()} onResolve={vi.fn()} />)
        expect(screen.getByText('Open company')).toBeTruthy()
        expect(screen.queryByText('Open coverage')).toBeNull()
    })

    // THE WORK LANDED. The revision the card asked for was saved on the desk, the server closed the
    // card with the analyst's own account of what moved, and the chip has to SAY it — a "Done" that
    // sends the reader back into the thesis to learn whether anything changed is not an answer.
    it('resolved by the revision landing: reads "Revised" and shows what moved', () => {
        render(<CoverageEventBubble msg={{ ...msg, status: 'done', resolveOutcome: 'revised', resolveNote: 'Re-modelled — rating sell → hold, PT 85 → 92' }} onResolve={vi.fn()} />)
        expect(screen.getByText(/✓ Revised/)).toBeTruthy()
        expect(screen.getByText('Re-modelled — rating sell → hold, PT 85 → 92')).toBeTruthy()
        // The original ask stays beneath, so a scrolled-back card still says what it was.
        expect(screen.getByText('NVDA reached our price target.')).toBeTruthy()
        expect(screen.queryByText('Revise thesis')).toBeNull()
    })

    it('a resolution without a note renders the chip as before — no empty line', () => {
        const { container } = render(<CoverageEventBubble msg={{ ...msg, status: 'done', resolveOutcome: 'retired' }} onResolve={vi.fn()} />)
        expect(screen.getByText(/✓ Retired/)).toBeTruthy()
        expect(container.querySelector('.social-chat__invalidation-alert-note')).toBeNull()
    })
})

describe('CoverageEventBubble — validating is a read (2026-10-25)', () => {
    beforeEach(() => vi.spyOn(eventBus, 'emit'))
    afterEach(() => { vi.restoreAllMocks(); cleanup() })

    it('opens the company to read, even on a card posted with "Revise thesis"', () => {
        const msg = { id: 'mv', type: 'coverage_event', content: 'NVDA thesis is playing out.', payload: { kind: 'coverage', symbol: 'NVDA', coverageId: 'cov1', state: 'validating' }, actions: { primary: { label: 'Revise thesis', resolvesOn: 'work' }, dismiss: true } }
        render(<CoverageEventBubble msg={msg} onClose={vi.fn()} onResolve={vi.fn()} />)
        expect(screen.queryByText('Revise thesis')).toBeNull()
        fireEvent.click(screen.getByText('Open company'))
        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_COVERAGE, { coverageId: 'cov1', symbol: 'NVDA' })
    })
})

describe('CoverageRefreshedBubble', () => {
    beforeEach(() => vi.spyOn(eventBus, 'emit'))
    afterEach(() => { vi.restoreAllMocks(); cleanup() })

    const fromReview = {
        id: 'm2', type: 'coverage_refreshed', content: 'Fresh research on NVDA is ready.',
        payload: { kind: 'coverage', symbol: 'NVDA', coverageId: 'cov1', portfolioId: 'pf1', ok: true },
    }

    it('primary "Resume review" reopens the portfolio review — and LEAVES IT PENDING', () => {
        const onResolve = vi.fn(), onClose = vi.fn()
        render(<CoverageRefreshedBubble msg={fromReview} onClose={onClose} onResolve={onResolve} />)

        fireEvent.click(screen.getByText('Resume review'))

        expect(eventBus.emit).toHaveBeenCalledWith(PORTFOLIO_REVIEW, { portfolioId: 'pf1', reviewMode: true })
        expect(onResolve).toHaveBeenCalledWith('m2', { status: 'pending', outcome: 'opened' })
        expect(onClose).toHaveBeenCalled()
    })

    // With no portfolioId the card is a READ since the old coverage ended (2026-12-05): the company in the Forecast view,
    // and opening it completes the card — whatever label it was stored with.
    it('with no portfolioId, primary reads the company and completes the card', () => {
        const onResolve = vi.fn()
        const standalone = { ...fromReview, payload: { ...fromReview.payload, portfolioId: null }, actions: { primary: { label: 'Open coverage', resolvesOn: 'work' }, dismiss: true } }
        render(<CoverageRefreshedBubble msg={standalone} onClose={vi.fn()} onResolve={onResolve} />)

        expect(screen.queryByText('Open coverage')).toBeNull()
        fireEvent.click(screen.getByText('Open company'))

        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_COVERAGE, { coverageId: 'cov1', symbol: 'NVDA' })
        expect(onResolve).toHaveBeenCalledWith('m2', { status: 'done', outcome: 'opened' })
    })

    // PROMETHEUS REVISES ON HIS OWN (2026-10-25): a house re-model's card is the "done" message — it opens
    // the revised thesis to read (and opening it completes it), never another revise turn.
    it('a house re-model opens the company to read, and opening it completes the card', () => {
        const onResolve = vi.fn()
        const house = { ...fromReview, content: 'Prometheus revised NVDA — the price reached our target: Re-modelled — PT 200 → 240.', payload: { ...fromReview.payload, portfolioId: null, house: true }, actions: { primary: { label: 'Open thesis', resolvesOn: 'open' }, dismiss: true } }
        render(<CoverageRefreshedBubble msg={house} onClose={vi.fn()} onResolve={onResolve} />)

        expect(screen.getByText('Research · NVDA revised')).toBeTruthy()
        expect(screen.queryByText('Revise thesis')).toBeNull()
        fireEvent.click(screen.getByText('Open company'))

        expect(eventBus.emit).toHaveBeenCalledWith(OPEN_COVERAGE, { coverageId: 'cov1', symbol: 'NVDA' })
        expect(onResolve).toHaveBeenCalledWith('m2', { status: 'done', outcome: 'opened' })
    })

    // A PASS (2026-10-02): the re-model reviewed the thesis and kept the target, with a reason. It is
    // a verdict, so the heading must not read as a failure.
    it('a pass reads as a kept target, never as a failed refresh', () => {
        render(<CoverageRefreshedBubble msg={{ ...fromReview, payload: { ...fromReview.payload, ok: false, pass: true } }} onClose={vi.fn()} onResolve={vi.fn()} />)
        expect(screen.getByText(/target kept/)).toBeTruthy()
        expect(screen.queryByText(/refresh failed/)).toBeNull()
    })

    it('a failed refresh (ok:false) still shows the resume action', () => {
        render(<CoverageRefreshedBubble msg={{ ...fromReview, payload: { ...fromReview.payload, ok: false } }} onClose={vi.fn()} onResolve={vi.fn()} />)
        expect(screen.getByText(/refresh failed/)).toBeTruthy()
        expect(screen.getByText('Resume review')).toBeTruthy()
    })

    // THE BUG (2026-09-24). A scheduled re-model that stored NOTHING is now posted with a Dismiss
    // and no primary (chat.service `dismissOnly`) — it has nothing to open, and the "Open coverage"
    // it used to carry only switched to the Analyst desk, which shows whatever was last researched
    // there. The shell must honour that shape: Dismiss alone, and the card still clearable.
    it('a house refresh that stored nothing renders Dismiss and NO primary', () => {
        const onResolve = vi.fn()
        const nothing = {
            ...fromReview,
            payload: { ...fromReview.payload, portfolioId: null, ok: false, house: true },
            actions: { dismiss: true },
        }
        render(<CoverageRefreshedBubble msg={nothing} onClose={vi.fn()} onResolve={onResolve} />)

        expect(screen.getByText(/refresh failed/)).toBeTruthy()
        expect(screen.queryByText('Revise thesis')).toBeNull()
        fireEvent.click(screen.getByText('Dismiss'))
        expect(onResolve).toHaveBeenCalledWith('m2', { status: 'dismissed', outcome: 'dismissed' })
        expect(eventBus.emit).not.toHaveBeenCalled()
    })

    // Older history posted before `dismissOnly` existed carries a primary, and must keep it — the
    // absence of a primary is read off `actions`, never inferred from the payload.
    // Since 2026-10-25 a house card's button opens the thesis to read (Prometheus revises on his own).
    it('a legacy failed-refresh card with a stored primary keeps a button — the read one', () => {
        const legacy = {
            ...fromReview,
            payload: { ...fromReview.payload, portfolioId: null, ok: false, house: true },
            actions: { primary: { label: 'Open coverage', resolvesOn: 'open' }, dismiss: true },
        }
        render(<CoverageRefreshedBubble msg={legacy} onClose={vi.fn()} onResolve={vi.fn()} />)
        expect(screen.getByText('Open company')).toBeTruthy()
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
