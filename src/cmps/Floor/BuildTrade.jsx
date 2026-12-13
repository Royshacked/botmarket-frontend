import { useState } from 'react'
import PropTypes from 'prop-types'
import { mentorService } from '../../services/mentor/mentor.service.remote.js'
import { useBrokerAccounts } from '../../customHooks/useBrokerAccounts.js'
import { AccountSelector } from '../AccountSelector/AccountSelector.jsx'
import { SetupSummary } from '../MentorPanel/SetupSummary.jsx'
import { showErrorMsg, showSuccessMsg } from '../../services/event-bus.service.js'

// BUILD TRADE (docs/design/network-ui.md 7, 8 — Roy, 2026-12-13): the house's plan for one horizon, or the combined plan,
// becomes the user's setup. The levels are the house's (the server rebuilds them — the browser never sends a price); the
// user gives only the size and the account, as on Mentor's form in the detail window (the same summary under it). Preview
// sizes it; Generate saves it (a combined plan's parts together). Nothing to confirm about scenarios: Proteus chose them.

export const SIZE_CHOICES = Object.freeze([
    { unit: 'risk_cash', label: 'Risk ($)' },
    { unit: 'risk_pct', label: 'Risk (% of the account)' },
    { unit: 'size_cash', label: 'Position ($)' },
    { unit: 'shares', label: 'Shares' },
])

export function BuildTrade({ symbol, plan, label, onDone = null }) {
    const { availableAccounts, selectedAccounts, setSelectedAccounts, mainAccountId, setMainAccountId } = useBrokerAccounts()
    const [unit, setUnit] = useState('risk_cash')
    const [value, setValue] = useState('')
    const [preview, setPreview] = useState(null)
    const [busy, setBusy] = useState(false)
    const sizing = Number(value) > 0 ? { unit, value: Number(value) } : null
    const accounts = availableAccounts.filter(a => selectedAccounts.includes(a.id))

    async function look() {
        setBusy(true)
        try { setPreview(await mentorService.previewFromHouse({ symbol, plan, sizing, accounts })) }
        catch (err) { showErrorMsg(err?.response?.data?.reason ?? 'The house’s plan could not be read'); setPreview(null) }
        finally { setBusy(false) }
    }
    async function generate() {
        setBusy(true)
        try {
            await mentorService.confirmFromHouse({ symbol, plan, sizing, accounts, mainAccountId })
            showSuccessMsg(`${symbol}: your setup is saved`)
            onDone?.()
        } catch (err) { showErrorMsg(err?.response?.data?.reason ?? 'It could not be saved') }
        finally { setBusy(false) }
    }
    const problems = preview?.problems ?? []
    const missing = [...new Set((preview?.readiness ?? []).flatMap(r => r?.missing ?? []))]
    const ready = Boolean(preview && sizing && accounts.length && !problems.length && !missing.length)
    return (
        <div className="fv-build" aria-label={`Build trade — ${label}`}>
            <p className="fv-call"><b>Build trade — {label}.</b> The levels are the house’s; give the size and the account.</p>
            <div className="fv-build__row">
                <label className="fv-build__field">Size
                    <select value={unit} onChange={e => { setUnit(e.target.value); setPreview(null) }} aria-label="Size by">
                        {SIZE_CHOICES.map(c => <option key={c.unit} value={c.unit}>{c.label}</option>)}
                    </select>
                </label>
                <label className="fv-build__field">Amount
                    <input type="number" min="0" step="any" value={value} onChange={e => { setValue(e.target.value); setPreview(null) }} aria-label="Amount" />
                </label>
            </div>
            <AccountSelector accounts={availableAccounts} selectedIds={selectedAccounts} onChange={ids => { setSelectedAccounts(ids); setPreview(null) }}
                mainAccountId={mainAccountId} onMainChange={setMainAccountId} />
            <div className="fv-actions">
                <button type="button" className="floor-queued__btn" onClick={look} disabled={busy || !sizing}>{busy && !preview ? 'Sizing…' : 'Size it'}</button>
                <button type="button" className="floor-queued__btn" onClick={generate} disabled={busy || !ready}>{busy && preview ? 'Saving…' : 'Generate setup'}</button>
            </div>
            {!accounts.length && <p className="fv-dim">Pick an account to trade it in.</p>}
            {problems.length > 0 && <p className="fm-note">{problems.join('; ')}</p>}
            {missing.length > 0 && <p className="fv-dim">Still needs: {missing.join(', ')}</p>}
            {(preview?.setups ?? []).map((s, i) => <SetupSummary key={i} setup={s} readOnly />)}
        </div>
    )
}
BuildTrade.propTypes = {
    symbol: PropTypes.string.isRequired,
    // A horizon's key ('h1' …) or 'combined'.
    plan:   PropTypes.string.isRequired,
    label:  PropTypes.string.isRequired,
    onDone: PropTypes.func,
}
