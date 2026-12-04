import PropTypes from 'prop-types'
import { AxlMark } from '../AxlMark.jsx'

/**
 * Axl's mark and greeting — the empty chat's first line (lifted from the old hub, phase 7). The mark is the rock
 * (AxlMark, 2026-12-04); its ids are per copy, so a second greeting on the page (the history drawer) cannot borrow them.
 */
export function AxlGreeting({ name = '', question = null }) {
    return (
        <div className="chat-timeline__intro">
            <AxlMark full className="chat-timeline__mark" />
            <h2 className="chat-timeline__greeting">
                Hi{name ? ` ${name}` : ''}, I&apos;m <span className="chat-timeline__wordmark"><b>A</b>xl</span>.
            </h2>
            {question && <p className="chat-timeline__question">{question}</p>}
        </div>
    )
}

AxlGreeting.propTypes = {
    name:     PropTypes.string,
    question: PropTypes.string,
}
