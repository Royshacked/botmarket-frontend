import { useCallback, useEffect, useState } from 'react'
import { forecastService } from '../services/forecast/forecast.service.remote.js'
import { SEEN_KEY, isUnseen } from '../cmps/Floor/today.utils.js'

// TODAY'S LIST, shared by its window (TodayPanel) and the chat header's button (docs/design/today-list.md §8 4): read on
// mount, every POLL_MS and when the tab comes back; `unseen` while the day's list has not been opened on this browser.
// One read for every reader of the hook (a module cache), so the button and the window never disagree.

const POLL_MS = 15 * 60 * 1000
const listeners = new Set()
let cache = { status: 'idle', data: null }
let inflight = null

const readSeen = () => { try { return localStorage.getItem(SEEN_KEY) } catch { return null } }
const publish = (next) => { cache = next; for (const l of listeners) l(cache) }

async function load() {
    if (inflight) return inflight
    // Through a promise: a throw before the read (a stubbed client) is a failed read, never a crash.
    inflight = Promise.resolve().then(() => forecastService.getToday())
        .then(data => publish({ status: 'ready', data }))
        .catch(() => publish({ status: cache.data ? 'ready' : 'error', data: cache.data }))
        .finally(() => { inflight = null })
    return inflight
}

/** Test seam. */
export function _resetTodayCache() { cache = { status: 'idle', data: null }; inflight = null; listeners.clear() }

export function useTodayList() {
    const [state, setState] = useState(cache)
    const [seen, setSeen] = useState(readSeen)

    useEffect(() => {
        const onChange = (s) => setState(s)
        const onSeen = () => setSeen(readSeen())
        listeners.add(onChange)
        window.addEventListener('today-list-seen', onSeen)
        if (cache.status === 'idle') load()
        const t = setInterval(load, POLL_MS)
        const onVisible = () => { if (document.visibilityState === 'visible') load() }
        document.addEventListener('visibilitychange', onVisible)
        return () => { listeners.delete(onChange); window.removeEventListener('today-list-seen', onSeen); clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
    }, [])

    /** The day's list was opened: the button stops pulsing (on every reader of the hook). */
    const markSeen = useCallback(() => {
        const day = cache.data?.date
        if (!day) return
        try { localStorage.setItem(SEEN_KEY, day) } catch { /* private mode: it pulses again next load */ }
        window.dispatchEvent(new Event('today-list-seen'))
    }, [])

    return { status: state.status, list: state.data, unseen: isUnseen(state.data, seen), markSeen, reload: load }
}
