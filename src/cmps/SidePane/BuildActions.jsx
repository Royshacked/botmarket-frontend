import { useState } from 'react'
import PropTypes from 'prop-types'
import { ChatActions } from './ChatActions.jsx'
import { dismissAction } from './buildStatus.js'
import { STALE_MIN, ageMinutes, confirmAction, confirmLabel, canChange } from '../ChatTimeline/buildSummary.utils.js'
import { showErrorMsg } from '../../services/event-bus.service.js'

// THE BUILD'S BUTTONS IN ITS PANE (Roy, 2026-12-02 — modes-and-builders.md M20). An open build stays open until the user
// presses one of these; while they are with Axl the buttons are here, under the build's status in its builder's pane (on
// a phone with the sheet down, under the chat — ChatActions). One bar per status:
//   queued · building · awaiting   Dismiss — nothing on the table yet, and still the user's to throw away
//   ready                          Confirm (Recheck first when it is stale) · Change · Dismiss
//   declined                       Change · Dismiss
//   failed                         Retry · Dismiss
// Dismiss of new work is the session's `discard`; of a saved item being revised / reviewed, its Later (dismissAction). A
// declined or failed build has nothing to save — it is dropped (builds.rework 'drop'), as the chat's bar does.

export function BuildActions({ agent, build, session, deskProps = {} }) {
    const [changing, setChanging] = useState(false)
    const [text, setText] = useState('')
    const [sending, setSending] = useState(false)
    const state = session?.agentState?.[agent] ?? null
    const accounts = deskProps.accounts ?? []
    const mainAccountId = deskProps.mainAccountId ?? null
    const age = ageMinutes(build)
    const stale = build.status === 'ready' && canChange(agent) && age != null && age >= STALE_MIN

    async function run(fn, fallback, after = null) {
        setSending(true)
        const r = await fn()
        setSending(false)
        if (!r?.ok) showErrorMsg(r?.message ?? fallback)
        else after?.(r)
        return r
    }
    const confirm = () => run(() => session.commit(agent, confirmAction(agent, state), { accounts, mainAccountId }), 'It could not be saved',
        (r) => deskProps.onSaved?.({ agent, action: confirmAction(agent, state), result: r.result }))
    const recheck = () => run(() => session.reworkBuild(agent, 'recheck'), 'The recheck did not start')
    const retry   = () => run(() => session.reworkBuild(agent, 'retry'), 'The retry did not start')
    const sendBack = () => run(() => session.reworkBuild(agent, 'change', text.trim()), 'The change did not go through', () => { setChanging(false); setText('') })
    const dismiss = () => {
        if (!window.confirm(`Dismiss ${build.title}? Nothing of it is saved.`)) return null
        return ['declined', 'failed'].includes(build.status)
            ? run(() => session.reworkBuild(agent, 'drop'), 'It could not be dismissed')
            : run(() => session.commit(agent, dismissAction(state)), 'It could not be dismissed')
    }
    const btn = 'build-bar__btn side-pane__build-btn'
    const dismissBtn = <button type="button" className={btn} onClick={dismiss} disabled={sending}>Dismiss</button>
    const changeBox = changing && (
        <span className="build-bar__change">
            <input value={text} onChange={e => setText(e.target.value)} placeholder="What should change?" aria-label="The change" maxLength={1000} />
            <button type="button" className={btn} onClick={sendBack} disabled={!text.trim() || sending}>Rebuild</button>
            <button type="button" className={btn} onClick={() => { setChanging(false); setText('') }}>Cancel</button>
        </span>
    )
    const changeBtn = canChange(agent) && !changing && <button type="button" className={btn} onClick={() => setChanging(true)} disabled={sending}>Change</button>

    let buttons
    if (build.status === 'failed') {
        buttons = <><button type="button" className={btn} onClick={retry} disabled={sending}>Retry</button>{dismissBtn}</>
    } else if (build.status === 'declined') {
        buttons = <>{changeBox}{changeBtn}{dismissBtn}</>
    } else if (build.status === 'ready') {
        buttons = (
            <>
                {stale && <span className="build-summary__stale">Built {age} min ago — prices move.</span>}
                {stale
                    ? <button type="button" className={`${btn} build-bar__btn--primary`} onClick={recheck} disabled={sending}>Recheck it</button>
                    : <button type="button" className={`${btn} build-bar__btn--primary`} onClick={confirm} disabled={sending}>{confirmLabel(agent, state)}</button>}
                {stale && <button type="button" className={btn} onClick={confirm} disabled={sending}>Confirm as is</button>}
                {changeBox}{changeBtn}{dismissBtn}
            </>
        )
    } else {
        buttons = dismissBtn
    }
    return (
        <ChatActions>
            <div className="side-pane__build-actions desk-surface__bar" role="group" aria-label={`${build.title} — actions`}>{buttons}</div>
        </ChatActions>
    )
}
BuildActions.propTypes = {
    agent: PropTypes.string.isRequired, build: PropTypes.object.isRequired, session: PropTypes.object, deskProps: PropTypes.object,
}
