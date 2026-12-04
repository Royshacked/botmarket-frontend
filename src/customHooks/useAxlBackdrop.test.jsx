import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

// .jsx for vitest's scope. THE CHAT BACKDROP as a user preference (Roy, 2026-12-03): stored, shared by every open chat at
// once, an unknown value read as the default, and synced to the account with the other UI preferences.
const { useAxlBackdrop, readBackdrop, BACKDROP_KEY, BACKDROP_DEFAULT } = await import('./useAxlBackdrop.js')
const { collectPreferences, applyPreferences } = await import('../services/preferences.service.js')

beforeEach(() => { localStorage.clear() })

describe('useAxlBackdrop', () => {
    it('defaults to Calm in the storm; an unknown stored value — the removed desk too — is the default', () => {
        expect(readBackdrop()).toBe(BACKDROP_DEFAULT)
        localStorage.setItem(BACKDROP_KEY, 'beach')
        expect(readBackdrop()).toBe('storm')
        localStorage.setItem(BACKDROP_KEY, 'desk')
        expect(readBackdrop()).toBe('storm')
        localStorage.setItem(BACKDROP_KEY, 'rock')
        expect(readBackdrop()).toBe('rock')
    })

    it('a choice is stored, reaches every open chat at once, and syncs with the account preferences', () => {
        const a = renderHook(() => useAxlBackdrop())
        const b = renderHook(() => useAxlBackdrop())
        act(() => a.result.current.setBackdrop('none'))
        expect(localStorage.getItem(BACKDROP_KEY)).toBe('none')
        expect(b.result.current.backdrop).toBe('none')
        expect(collectPreferences()).toMatchObject({ axlBackdrop: 'none' })
    })

    it("the account's choice, applied at login, reaches an open chat without a reload", () => {
        const a = renderHook(() => useAxlBackdrop())
        expect(a.result.current.backdrop).toBe('storm')
        act(() => applyPreferences({ axlBackdrop: 'none' }))
        expect(a.result.current.backdrop).toBe('none')
    })
})
