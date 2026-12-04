import { useState, useCallback } from 'react'
import { useWindowEvent } from './useWindowEvent.js'
import { queuePrefSync, PREFS_APPLIED_EVENT } from '../services/preferences.service.js'

/**
 * THE CHAT BACKDROP — the user's choice (Roy, 2026-12-03: "can we make the img a choice in user preferences?"), in
 * Profile → Appearance. Stored like every UI preference (localStorage, synced to the account — preferences.service
 * PREF_KEYS); an in-tab event and the cross-tab `storage` event keep every open chat in step the moment it changes.
 * The photo itself and the code-level switch are ChatTimeline/axlBackdrop.js.
 */
export const BACKDROP_KEY = 'axlBackdrop'
const EVT = 'axl-backdrop-change'

/** The choices, in the order the select shows them. `none` shows the plain chat. */
export const BACKDROPS = Object.freeze([
    // Roy's own picture (2026-12-03: "Axl is the father of peace … trading stable and relaxed, not a roller coaster"):
    // a man at his laptop on a rock, calm, the storm breaking around him. The desk photo it sat beside was removed the
    // same day; a stored 'desk' reads as this default.
    { id: 'storm', label: 'Calm in the storm' },
    // Roy's second picture (2026-12-04): the same calm on a rock with AXL carved in it.
    { id: 'rock', label: 'AXL rock' },
    { id: 'none', label: 'None' },
])
export const BACKDROP_DEFAULT = 'storm'

/** The stored choice, or the default for anything unknown. */
export function readBackdrop() {
    const v = localStorage.getItem(BACKDROP_KEY)
    return BACKDROPS.some(b => b.id === v) ? v : BACKDROP_DEFAULT
}

export function useAxlBackdrop() {
    const [backdrop, setState] = useState(readBackdrop)
    const sync = useCallback(() => setState(readBackdrop()), [])
    useWindowEvent(EVT, sync)         // same-tab updates
    useWindowEvent('storage', sync)   // other tabs
    useWindowEvent(PREFS_APPLIED_EVENT, sync)   // the account's copy, applied at login

    const setBackdrop = useCallback((id) => {
        const v = BACKDROPS.some(b => b.id === id) ? id : BACKDROP_DEFAULT
        localStorage.setItem(BACKDROP_KEY, v)
        window.dispatchEvent(new Event(EVT))
        queuePrefSync()
    }, [])

    return { backdrop, setBackdrop }
}
