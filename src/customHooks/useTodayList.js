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

// ONE poll for every reader (review 2026-12-08: each mounted hook ran its own timer): started with the first listener,
// stopped with the last.
let timer = null
const onVisible = () => { if (document.visibilityState === 'visible') load() }
function startPoll() {
    if (timer) return
    timer = setInterval(load, POLL_MS)
    document.addEventListener('visibilitychange', onVisible)
}
function stopPoll() {
    clearInterval(timer)
    timer = null
    document.removeEventListener('visibilitychange', onVisible)
}

/** Test seam. */
export function _resetTodayCache() { cache = { status: 'idle', data: null }; inflight = null; listeners.clear(); stopPoll() }
/** Test seam: whether the one poll is running. */
export const _polling = () => timer !== null

export function useTodayList() {
    const [state, setState] = useState(cache)
    const [seen, setSeen] = useState(readSeen)

    useEffect(() => {
        const onChange = (s) => setState(s)
        const onSeen = () => setSeen(readSeen())
        listeners.add(onChange)
        window.addEventListener('today-list-seen', onSeen)
        if (cache.status === 'idle') load()
        startPoll()
        return () => {
            listeners.delete(onChange)
            window.removeEventListener('today-list-seen', onSeen)
            if (!listeners.size) stopPoll()
        }
    }, [])

    /** The day's list was opened: the button stops pulsing — here at once (every reader of the hook), and on the
     *  account, so the user's other devices stop on their next read (Roy, 2026-12-08). Once per day per browser. */
    const markSeen = useCallback(() => {
        const day = cache.data?.date
        if (!day || readSeen() === day) return
        try { localStorage.setItem(SEEN_KEY, day) } catch { /* private mode: the account still keeps it */ }
        window.dispatchEvent(new Event('today-list-seen'))
        Promise.resolve().then(() => forecastService.markTodaySeen(day)).catch(() => { /* best effort: this browser knows */ })
    }, [])

    // Seen here OR on the account (another device opened it).
    const unseen = isUnseen(state.data, seen) && !state.data?.seen
    return { status: state.status, list: state.data, unseen, markSeen, reload: load }
}
