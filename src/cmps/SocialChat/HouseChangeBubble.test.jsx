import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const answer = vi.fn()
vi.mock('../../services/manual/manual.service.remote', () => ({ manualService: {} }))
vi.mock('../../services/mentor/mentor.service.remote', () => ({ mentorService: { answerHouseChange: (...a) => answer(...a) } }))

import { HouseChangeBubble, CardBubble } from './ChatWindow.jsx'

// The house's plan behind a user's setup changed or ended (network-ui.md 9, 14 — backend houseChange.service.js):
// Confirm takes the change, Dismiss keeps the user's setup.
const msg = (payload = {}, label = 'Confirm') => ({
    id: 'm1', type: 'house_change',
    content: 'The house moved the plan behind your ACME position: stop 92, targets 115. Confirm to take them all, or dismiss to keep yours.',
    actions: { primary: { label }, dismiss: true },
    payload: { kind: 'redraw', in_position: true, setupId: 's1', asset: 'ACME', stop: 92, targets: [115], ...payload },
})

describe('HouseChangeBubble', () => {
    afterEach(() => { cleanup(); answer.mockReset() })

    it('Confirm takes the change and closes the card with what was done; in a position it says so', async () => {
        answer.mockResolvedValue({ ok: true, done: 'moved' })
        const onResolve = vi.fn()
        render(<HouseChangeBubble msg={msg()} onResolve={onResolve} />)
        expect(screen.getByText(/in a position/)).toBeTruthy()
        expect(screen.getByText(/The house redrew its plan/)).toBeTruthy()
        fireEvent.click(screen.getByText('Confirm'))
        await waitFor(() => expect(answer).toHaveBeenCalledWith('s1', 'confirm'))
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith('m1', { status: 'done', outcome: 'moved' }))
    })

    it('Dismiss keeps the user\'s setup; a retired plan reads as ended, with its own label', async () => {
        answer.mockResolvedValue({ ok: true, done: 'kept' })
        const onResolve = vi.fn()
        render(<HouseChangeBubble msg={msg({ kind: 'retired', in_position: false }, 'Close it')} onResolve={onResolve} />)
        expect(screen.getByText(/The house’s plan ended/)).toBeTruthy()
        expect(screen.getByText('Close it')).toBeTruthy()
        fireEvent.click(screen.getByText('Dismiss'))
        await waitFor(() => expect(answer).toHaveBeenCalledWith('s1', 'dismiss'))
        await waitFor(() => expect(onResolve).toHaveBeenCalledWith('m1', { status: 'dismissed', outcome: 'kept' }))
    })

    it('a refusal keeps the card standing with the reason; the dispatch draws it only with its setup', async () => {
        answer.mockRejectedValue({ response: { data: { error: 'no_venue' } } })
        const onResolve = vi.fn()
        render(<HouseChangeBubble msg={msg()} onResolve={onResolve} />)
        fireEvent.click(screen.getByText('Confirm'))
        await waitFor(() => expect(screen.getByText(/no_venue/)).toBeTruthy())
        // Only the shell's 'opened' mark — the card is not closed.
        expect(onResolve.mock.calls.map(c => c[1].status)).toEqual(['pending'])
        cleanup()
        render(<CardBubble msg={{ ...msg(), payload: {} }} fallback={<span>plain</span>} />)
        expect(screen.getByText('plain')).toBeTruthy()
    })
})
