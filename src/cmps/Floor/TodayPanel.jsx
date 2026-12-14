import { useEffect } from 'react'
import PropTypes from 'prop-types'
import { DetailPanel } from '../DetailPanel/DetailPanel.jsx'
import { useDetailPanel } from '../DetailPanel/detailPanel.store.js'
import { CompanyLogo } from '../CompanyLogo/CompanyLogo.jsx'
import { useTodayList } from '../../customHooks/useTodayList.js'
import { dayText } from './houseTrade.utils.js'
import { verdictText, priceText, oddsText, planText, planOddsText, stateText, titleText } from './today.utils.js'
import './TodayPanel.scss'

// TODAY'S LIST (docs/design/today-list.md §5; Roy, 2026-12-08) — the companies worth a look today, in the detail window
// over the chat: per row the company, the verdict and until when, price → target, the odds, the house's line on why
// today, and the plan with its odds. Never how the house got there (UI principle 1). A row opens the company's page.

export const TODAY_PANEL_ID = 'today'

export function TodayPanel({ onCompany }) {
    const { isOpen } = useDetailPanel(TODAY_PANEL_ID)
    const { status, list, markSeen, reload } = useTodayList()

    // Opened with today's list in it: seen (the header button stops pulsing); a fresh read on every open.
    useEffect(() => { if (isOpen) reload() }, [isOpen]) // eslint-disable-line react-hooks/exhaustive-deps -- once per open
    useEffect(() => { if (isOpen && list?.date) markSeen() }, [isOpen, list?.date, markSeen])

    const meta = list?.date ? dayText(list.date) : null
    return (
        <DetailPanel id={TODAY_PANEL_ID} kicker="For today" title={list?.date ? titleText(list) : 'For today'} meta={meta} className="cal-panel today-panel" container bare>
            {status === 'error' && !list && <p className="today-panel__note">The list couldn’t load just now.</p>}
            {(status === 'idle' || (status !== 'error' && !list)) && <p className="today-panel__note">Loading…</p>}
            {list && !list.date && <p className="today-panel__note">The first list comes out on the next trading morning.</p>}
            {list?.date && !list.picks.length && <p className="today-panel__note">{list.none_why ?? 'Nothing stands out today.'}</p>}
            {list?.picks?.length > 0 && (
                <ol className="today-list">
                    {list.picks.map(p => <TodayRow key={p.symbol} pick={p} onOpen={() => onCompany?.(p.symbol)} />)}
                </ol>
            )}
        </DetailPanel>
    )
}

TodayPanel.propTypes = { onCompany: PropTypes.func }

function TodayRow({ pick, onOpen }) {
    return (
        <li className="today-row">
            <button type="button" className="today-row__open" onClick={onOpen}>
                <span className="today-row__head">
                    <span className="today-row__co"><CompanyLogo symbol={pick.symbol} size={36} /><b>{pick.symbol}</b>{pick.name && <span className="today-row__name">{pick.name}</span>}</span>
                    <span className={`today-row__verdict today-row__verdict--${pick.verdict}`}>{verdictText(pick)}</span>
                </span>
                <span className="today-row__nums">
                    <span>{priceText(pick)}</span>
                    {oddsText(pick) && <span className="today-row__odds">{oddsText(pick)}</span>}
                </span>
                {/* The guard (backend today/view.js): the trade changed since the list was made; the list is being re-made. */}
                {pick.under_review && <span className="today-row__line today-row__review" role="status">Under review — the house changed its view on this name since this list was made.</span>}
                <span className="today-row__line">{pick.line}</span>
                {pick.plans.map(x => (
                    <span key={x.id ?? `${x.way}-${x.entry}-${x.stop}`} className="today-row__plan">
                        <span className="today-row__plan-what">{planText(x, pick.verdict)}</span>
                        <span className="today-row__plan-odds">{[planOddsText(x), stateText(x.state)].filter(Boolean).join(' · ')}</span>
                    </span>
                ))}
            </button>
        </li>
    )
}

TodayRow.propTypes = { pick: PropTypes.object.isRequired, onOpen: PropTypes.func.isRequired }
