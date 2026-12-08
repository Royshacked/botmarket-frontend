import { useState } from 'react'
import { showSuccessMsg } from '../../services/event-bus.service'
import { queuePrefSync } from '../../services/preferences.service.js'
import './PushAlertsSection.scss'

// TODAY'S LIST, ITS OFF SWITCH (docs/design/today-list.md §8 4; Roy, 2026-12-08: every user, with an off switch): the
// morning card in the chat and its notification. On unless switched off; synced to the account (`todayList`), where
// the server reads it (services/today/deliver.js).

const KEY = 'todayList'
const isOn = () => { try { return localStorage.getItem(KEY) !== 'false' } catch { return true } }

export function TodayListSection() {
    const [on, setOn] = useState(isOn)

    function toggle() {
        const next = !on
        try { localStorage.setItem(KEY, next ? 'true' : 'false') } catch { /* private mode: this session only */ }
        setOn(next)
        queuePrefSync()
        showSuccessMsg(next ? 'Today’s list: on' : 'Today’s list: off')
    }

    return (
        <section className="user-profile__section">
            <h2 className="user-profile__section-title">Today’s list</h2>
            <div className="user-profile__row">
                <span className="user-profile__label">Each trading morning</span>
                <span className="user-profile__value">{on ? 'On' : 'Off'}</span>
            </div>
            <p className="push-alerts__copy">The companies worth a look today, as a message in the chat and a notification.</p>
            <button className={`user-profile__btn ${on ? 'user-profile__btn--ghost' : 'user-profile__btn--primary'}`} onClick={toggle}>
                {on ? 'Turn off' : 'Turn on'}
            </button>
        </section>
    )
}
