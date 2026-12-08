import { useTodayList } from '../../customHooks/useTodayList.js'
import { eventBus, OPEN_TODAY_LIST } from '../../services/event-bus.service'

// THE CHAT BOX HEADER'S "TODAY" BUTTON (docs/design/today-list.md §8 4; Roy, 2026-12-08: "list btn hangs pulsing in chat
// box header"): opens today's list; PULSES while the day's list has not been opened. Hidden before the first list.
export function TodayButton() {
    const { list, unseen } = useTodayList()
    if (!list?.date) return null
    const n = list.picks?.length ?? 0
    return (
        <button type="button" className={`chat-timeline__action chat-timeline__today${unseen ? ' is-new' : ''}`}
            onClick={() => eventBus.emit(OPEN_TODAY_LIST)} title={n ? `${n} ${n === 1 ? 'company' : 'companies'} for today` : 'Nothing for today'}>
            For today{n ? <span className="chat-timeline__today-n">{n}</span> : null}
        </button>
    )
}
