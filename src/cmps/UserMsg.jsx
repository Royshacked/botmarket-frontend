import { eventBus, SHOW_MSG } from '../services/event-bus.service'
import { useState, useEffect, useRef } from 'react'
import { BotAvatarGlyph } from './AxlHub/AgentGlyphs.jsx'

// ONE toast card for everything that pops (Roy, 2026-12-03: "should look like the social chat notification style"):
// an avatar disc on the left, a "who" line, the message. A social-chat message (`msg.preview`, built by
// chatPreviewParts) fills it with its sender — the agent's own tinted sigil for a bot, an initial disc for a human. A
// plain app toast (success / error / info — saves, builds, Generate, failures) fills it with a glyph by its type and a
// short title by its type, unless the caller named one (`msg.title`).
const PLAIN = {
	success: { glyph: '✓', title: 'Done' },
	error:   { glyph: '!', title: 'Something went wrong' },
	info:    { glyph: 'i', title: 'Note' },
}

/** What a toast shows → `{ avatar, avatarCls, who, body }`. Pure. */
export function toastParts(msg) {
	if (msg?.preview) {
		const { who, body, agentKey, hue } = msg.preview
		return {
			avatar: agentKey ? <BotAvatarGlyph agentKey={agentKey} size={26} /> : (who?.[0]?.toUpperCase() ?? '💬'),
			avatarCls: (agentKey ? ' user-msg__avatar--bot' : '') + (hue && agentKey !== 'axl' ? ` user-msg__avatar--${hue}` : ''),
			who: who ?? 'New message',
			body,
		}
	}
	const kind = PLAIN[msg?.type] ? msg.type : 'info'
	return { avatar: PLAIN[kind].glyph, avatarCls: ` user-msg__avatar--${kind}`, who: msg?.title || PLAIN[kind].title, body: msg?.txt }
}

function ToastCard({ msg, clickable }) {
	const { avatar, avatarCls, who, body } = toastParts(msg)
	return (
		<div className="user-msg__chat">
			<span className={`user-msg__avatar${avatarCls}`} aria-hidden={msg?.preview ? undefined : 'true'}>{avatar}</span>
			<span className="user-msg__lines">
				<span className="user-msg__who">{who}</span>
				<span className="user-msg__text">{body}</span>
			</span>
			{clickable && <span className="user-msg__open" aria-hidden="true">›</span>}
		</div>
	)
}

export function UserMsg() {
	const [msg, setMsg] = useState(null)
	const timeoutIdRef = useRef()

	useEffect(() => {
		const unsubscribe = eventBus.on(SHOW_MSG, msg => {
			setMsg(msg)
			if (timeoutIdRef.current) clearTimeout(timeoutIdRef.current)
			// A notification (a bot chat preview) is NEVER auto-dismissed — it persists until the
			// user clicks it (which routes to the message in social chat) or closes it. Plain app
			// toasts (success/error/info) still auto-hide; errors get a longer read.
			if (msg?.type === 'chat') return
			const longDwell = msg?.type === 'error'
			timeoutIdRef.current = setTimeout(closeMsg, longDwell ? 6000 : 3000)
		})

		return unsubscribe
	}, [])

	function closeMsg() {
		setMsg(null)
	}

    function msgClass() {
        return msg ? 'visible' : ''
    }

    // An actionable toast (e.g. a chat preview) carries an onClick; clicking the
    // body runs it and dismisses. The close button opts out via stopPropagation.
    function handleActivate() {
        const cb = msg?.onClick
        closeMsg()
        cb?.()
    }

    const clickable = !!msg?.onClick
	return (
		<section
			className={`user-msg ${msg?.type ?? ''} ${msgClass()} ${clickable ? 'clickable' : ''}`}
			onClick={clickable ? handleActivate : undefined}
			onKeyDown={clickable ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleActivate() } }) : undefined}
			role={clickable ? 'button' : (msg?.type === 'error' ? 'alert' : 'status')}
			tabIndex={clickable ? 0 : undefined}
			// The card splits the line into name + body; the flat text stays the accessible
			// name so what's announced doesn't depend on the layout.
			aria-label={msg?.txt || undefined}
		>
			<button className="user-msg__close" aria-label="Dismiss" onClick={e => { e.stopPropagation(); closeMsg() }}>×</button>
			{msg && <ToastCard msg={msg} clickable={clickable} />}
		</section>
	)
}
