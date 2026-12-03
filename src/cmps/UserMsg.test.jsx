import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'
import { UserMsg } from './UserMsg.jsx'
import { showUserMsg, showSuccessMsg, showErrorMsg } from '../services/event-bus.service'
import { chatPreviewParts } from '../customHooks/useChatWs.js'

vi.mock('../services/chat/chatWs.service', () => ({ chatWsService: { connect: vi.fn(), disconnect: vi.fn(), on: vi.fn(), off: vi.fn() } }))
vi.mock('../services/chat/chat.service', () => ({ chatService: { getConversations: vi.fn() } }))
vi.mock('../services/sound.service', () => ({ playNotify: vi.fn() }))

afterEach(() => { cleanup(); vi.clearAllMocks() })

const toast = () => document.querySelector('.user-msg')

describe('UserMsg — the social-chat preview', () => {
    it('renders the sender and the message on their own lines (not one flat string)', () => {
        render(<UserMsg />)
        act(() => showUserMsg({
            txt:     '💬 Roy: did you see AVGO?',
            preview: chatPreviewParts({ senderId: 'u_42', senderName: 'Roy', content: 'did you see AVGO?' }),
            type:    'chat',
            onClick: vi.fn(),
        }))

        expect(screen.getByText('Roy').className).toBe('user-msg__who')
        expect(screen.getByText('did you see AVGO?').className).toBe('user-msg__text')
        // The flat line stays the accessible name, so what's announced doesn't depend on layout.
        expect(toast().getAttribute('aria-label')).toBe('💬 Roy: did you see AVGO?')
    })

    it('gives a human sender an initial disc and a bot its own tinted sigil', () => {
        const { rerender } = render(<UserMsg />)
        act(() => showUserMsg({ txt: 'x', preview: chatPreviewParts({ senderId: 'u_42', senderName: 'Roy', content: 'hey' }), type: 'chat' }))
        const human = document.querySelector('.user-msg__avatar')
        expect(human.textContent).toBe('R')
        expect(human.className).not.toMatch(/--bot/)

        rerender(<UserMsg />)
        act(() => showUserMsg({ txt: 'x', preview: chatPreviewParts({ senderId: 'mentor', content: 'a setup is ready' }), type: 'chat' }))
        const bot = document.querySelector('.user-msg__avatar')
        expect(bot.className).toMatch(/user-msg__avatar--bot/)
        expect(bot.querySelector('svg')).toBeTruthy()
    })

    it('renders a plain toast in the same card: a type glyph, a title by type, the line as the body', () => {
        render(<UserMsg />)
        act(() => showSuccessMsg('Coverage saved'))

        expect(document.querySelector('.user-msg__chat')).toBeTruthy()
        expect(document.querySelector('.user-msg__avatar').className).toMatch(/user-msg__avatar--success/)
        expect(document.querySelector('.user-msg__avatar').textContent).toBe('✓')
        expect(screen.getByText('Done').className).toBe('user-msg__who')
        expect(screen.getByText('Coverage saved').className).toBe('user-msg__text')
        expect(toast().getAttribute('aria-label')).toBe('Coverage saved')
        // Not clickable: no "open" affordance.
        expect(document.querySelector('.user-msg__open')).toBeNull()
    })

    it('an error says so in its title and glyph, and a caller may name the title', () => {
        render(<UserMsg />)
        act(() => showErrorMsg('The save timed out'))
        expect(screen.getByText('Something went wrong').className).toBe('user-msg__who')
        expect(document.querySelector('.user-msg__avatar').textContent).toBe('!')
        expect(toast().getAttribute('role')).toBe('alert')

        act(() => showErrorMsg('The save timed out', { title: 'Forecast' }))
        expect(screen.getByText('Forecast').className).toBe('user-msg__who')
    })

    it('auto-hides a plain toast (errors later) but never a chat preview', () => {
        vi.useFakeTimers()
        try {
            render(<UserMsg />)
            act(() => showSuccessMsg('ok'))
            act(() => { vi.advanceTimersByTime(3100) })
            expect(document.querySelector('.user-msg__chat')).toBeNull()

            act(() => showErrorMsg('bad'))
            act(() => { vi.advanceTimersByTime(3100) })
            expect(document.querySelector('.user-msg__chat')).toBeTruthy()
            act(() => { vi.advanceTimersByTime(3000) })
            expect(document.querySelector('.user-msg__chat')).toBeNull()

            act(() => showUserMsg({ txt: 'x', preview: chatPreviewParts({ senderId: 'u_1', senderName: 'Roy', content: 'hey' }), type: 'chat' }))
            act(() => { vi.advanceTimersByTime(60000) })
            expect(document.querySelector('.user-msg__chat')).toBeTruthy()
        } finally { vi.useRealTimers() }
    })

    it('dismisses on the close button without opening the conversation', () => {
        const onClick = vi.fn()
        render(<UserMsg />)
        act(() => showUserMsg({ txt: 'x', preview: chatPreviewParts({ senderId: 'u_1', senderName: 'Roy', content: 'hey' }), type: 'chat', onClick }))

        fireEvent.click(screen.getByLabelText('Dismiss'))
        expect(onClick).not.toHaveBeenCalled()
        expect(document.querySelector('.user-msg__chat')).toBeNull()
    })
})

describe('UserMsg — a plain-string toast', () => {
    // The string form rendered an EMPTY toast — UserMsg reads `msg.txt` (8f drive, 2026-10-18).
    it('shows the line, as an informational toast', () => {
        render(<UserMsg />)
        act(() => showUserMsg('Your queued list is on the Floor.'))
        expect(toast().textContent).toContain('Your queued list is on the Floor.')
        expect(toast().className).toMatch(/\binfo\b/)
    })
})
