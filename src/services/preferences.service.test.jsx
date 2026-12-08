import { describe, it, expect, afterEach, vi } from 'vitest'

// The account's copy of the server-read preferences wins at sign-in (review 2026-12-08: a browser shared by two users
// carried one's "For today: off" onto the other's account on the next sync).

vi.mock('./themeService', () => ({ initTheme: vi.fn(), initAccent: vi.fn() }))
vi.mock('./designService', () => ({ initDesign: vi.fn() }))
vi.mock('./candleColors.service', () => ({ CANDLE_PREF_KEYS: [], initCandleColors: vi.fn() }))
vi.mock('./http.service', () => ({ httpService: { get: vi.fn(), put: vi.fn() } }))
const { applyPreferences } = await import('./preferences.service.js')

afterEach(() => localStorage.clear())

describe('applyPreferences — the account wins for what the server reads', () => {
    it('a "For today" switch the account does not have is removed here; one it has is written', () => {
        localStorage.setItem('todayList', 'false')
        applyPreferences({ themeAppearance: 'grey' })
        expect(localStorage.getItem('todayList')).toBeNull()
        applyPreferences({ todayList: 'false' })
        expect(localStorage.getItem('todayList')).toBe('false')
    })
    it('how this browser looks is kept when the account lacks it', () => {
        localStorage.setItem('themeAppearance', 'white')
        applyPreferences({ todayList: 'true' })
        expect(localStorage.getItem('themeAppearance')).toBe('white')
    })
})
