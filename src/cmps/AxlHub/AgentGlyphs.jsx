import PropTypes from 'prop-types'
import { BrandTitle } from '../BrandTitle.jsx'
import { AgentGlyph } from './AgentBadges.jsx'
import { AGENTS, ASSISTANT } from './agentMeta.jsx'
import './AgentGlyphs.scss'

// ── Agent presentational pieces ────────────────────────────────────────────────
// Components only (data + timings live in agentMeta.jsx). Keeping this file
// component-only is what lets React Fast Refresh hot-update it.

// Small agent sigil used wherever an agent appears as an AVATAR — the chat rows, the social-chat conversation rows and
// the incoming-message preview toast. Axl shows his own mark (AgentGlyph → AxlMark, the rock); every other agent its
// own figure. Returns null for an unknown key.
export function BotAvatarGlyph({ agentKey, size = 28 }) {
    if (agentKey === 'axl') return <AgentGlyph agentKey="axl" size={size} />
    const meta = AGENTS[agentKey]
    if (!meta) return null
    return <AgentGlyph agentKey={agentKey} icon={meta.icon} size={size} />
}

BotAvatarGlyph.propTypes = {
    agentKey: PropTypes.string,
    size:     PropTypes.number,
}

// In-chat introduction prompt: the agent's empty-state greeting, styled to echo
// axl's own hub greeting (icon + "Hi, I'm …" + a line). Rendered inside each
// panel's fresh/empty message area; extra guidance or starter chips go as children.
export function AgentIntro({ agent, introOverride, hintOverride, children }) {
    return (
        <div className={`agent-intro agent-intro--${agent.hue}`}>
            {/* ONE AXL (one-axl.md, 2026-11-13): every desk greets as Axl, its role beside the name. */}
            <span className="agent-intro__icon">
                <AgentGlyph agentKey="axl" size={48} />
            </span>
            <p className="agent-intro__greeting">
                Hi, I&apos;m <span className="agent-intro__brand"><BrandTitle text={ASSISTANT} /></span>{agent.role ? <span className="agent-intro__role"> · {agent.role}</span> : null}.
            </p>
            <p className="agent-intro__intro">{introOverride ?? agent.intro}</p>
            {(hintOverride ?? agent.hint) && <p className="agent-intro__hint">{hintOverride ?? agent.hint}</p>}
            {children}
        </div>
    )
}

AgentIntro.propTypes = {
    agent:         PropTypes.object.isRequired,
    introOverride: PropTypes.string,
    hintOverride:  PropTypes.string,
    children:      PropTypes.node,
}

// Per-turn attribution tag (Claude-style): a small sigil + agent name shown under
// each assistant turn when the panel's own header is hidden (minimal layout).
export function AgentTurnTag({ agent, active = false }) {
    return (
        <span className={`agent-turn-tag${active ? ' is-active' : ''}`}>
            <span className="agent-turn-tag__icon">
                <AgentGlyph agentKey="axl" size={26} />
            </span>
            <span className="agent-turn-tag__name">{ASSISTANT}{agent.role ? ` · ${agent.role}` : ''}</span>
        </span>
    )
}

AgentTurnTag.propTypes = {
    agent:  PropTypes.object.isRequired,
    active: PropTypes.bool,
}
