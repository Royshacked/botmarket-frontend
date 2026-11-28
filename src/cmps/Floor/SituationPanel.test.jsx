import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { SituationPanel, SITUATION_PANEL_ID } from './SituationPanel.jsx'
import { openPanel, closePanel } from '../DetailPanel/detailPanel.store.js'
import { situationService } from '../../services/situation/situation.service.remote.js'

// The situation network's board (situation-network.md §11.6): the state, the trees, the questions, the industries.

vi.mock('../../services/situation/situation.service.remote.js', () => ({
    situationService: { getLatest: vi.fn(), getNodeHistory: vi.fn(), getScorecard: vi.fn(), override: vi.fn(), reopen: vi.fn(), access: vi.fn(), runNow: vi.fn(), runStatus: vi.fn(), getThemes: vi.fn(), getCompanies: vi.fn(), getFlags: vi.fn(), scenario: vi.fn() },
}))
// Mermaid does not draw in jsdom: the diagram is its text here.
vi.mock('./MermaidDiagram.jsx', () => ({ MermaidDiagram: ({ code, label }) => <pre aria-label={label}>{code}</pre> }))

const run = {
    run: { run_id: 'run_1', kind: 'weekly', as_of: '2025-01-14', stats: { cost_usd: 0.16, decisions: [{ decision: 'moves_option', applied: true, summary: 'Russia oil sanctions' }], rounds: 2, changes: [], entries: [{ name: 'Gold', side: 'win', level: 0.7 }] } },
    state: { as_of: '2025-01-14', sections: { regime: [{ text: '10-year 4.79%', tag: 'fact', source: 'FRED DGS10', as_of: '2025-01-13' }], policy: [], money: [], stories: [], prices: [], calendar: [] } },
    nodes: [
        { node_id: 'n1', tree: 'geopolitics', question: 'Does the US strike Iran?', status: 'live', kind: 'open', set_by: 'llm', resolve_by: '2025-03-31', reasoning: 'Talks stall.', woken: [],
            options: [{ key: 'strikes', label: 'Strikes', p: 0.35, signpost: 'carrier moves' }, { key: 'standoff', label: 'Standoff', p: 0.65 }] },
        { node_id: 'n2', tree: 'inflation_fed_rates', question: 'Does inflation rise again?', status: 'live', kind: 'open', set_by: 'llm', woken: [],
            options: [{ key: 'rises', label: 'Rises', p: 0.3 }, { key: 'falls', label: 'Falls', p: 0.7 }] },
    ],
    links: [{ from: { node_id: 'n1', option: 'strikes' }, to: { node_id: 'n2', option: 'rises' }, shift: 0.8 }],
    dropped: { considered: 3, open: 2, settled: 0, resolved: 0, dropped: [{ question: 'DOGE cuts?', reason: 'low_impact', flagged: false }] },
    industries: [{ code: 'OIL', name: 'Oil & Gas', p_win: 0.62, p_lose: 0.1, bucket: 'medium', agreement: 0.86, paths: [{ node_id: 'n1', option: 'strikes', question: 'Does the US strike Iran?', label: 'Strikes', weight: 1 }] }],
    outside: [], runs: [{ run_id: 'run_1', as_of: '2025-01-14', kind: 'weekly', stats: { cost_usd: 0.16 } }], canOverride: true,
}

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve() })
beforeEach(() => {
    situationService.getLatest.mockResolvedValue(run)
    situationService.getThemes.mockResolvedValue({ themes: [] })
    situationService.getFlags.mockResolvedValue({ as_of: null, flags: [] })
    situationService.getNodeHistory.mockResolvedValue([{ run_id: 'run_1', as_of: '2025-01-07', kind: 'build', set_by: 'llm', options: [{ label: 'Strikes', p: 0.2 }, { label: 'Standoff', p: 0.8 }] }])
    situationService.getScorecard.mockResolvedValue({ started_on: '2025-01-07', runs: 2, nodes: { all: { questions: 0 }, roy: { questions: 0 }, overridden: {}, accepted: {} },
        industries: { m6: { n: 0 } }, control: { m6: {} }, verdict: { months: 0.2, pass: false, checks: { '1_brier_beats_equal_odds': false } } })
    situationService.override.mockResolvedValue({ ok: true })
    situationService.reopen.mockResolvedValue({ ok: true })
    situationService.runStatus.mockResolvedValue({ running: null, last: null })
    situationService.runNow.mockResolvedValue({ ok: true })
})
afterEach(() => { cleanup(); closePanel(); vi.clearAllMocks() })

async function open() {
    render(<SituationPanel />)
    act(() => openPanel(SITUATION_PANEL_ID))
    await flush()
}

describe('SituationPanel', () => {
    it('companies: each part with its companies and call; its questions under their branch, odds moved from where they started', async () => {
        situationService.getCompanies.mockResolvedValue({ parts: [
            { key: 'co:CRWD', kind: 'co', source: 'big', status: 'open', symbol: 'CRWD', why: 'THE OPENING: a takeover', opened_on: '2026-11-23', reviewed_on: '2026-11-30',
                companies: [{ symbol: 'CRWD', name: 'CrowdStrike', exposure: 'the target', p_win: 0.7, p_lose: 0.1, call: 'win' }, { symbol: 'ZS', name: 'Zscaler', exposure: 'a peer', p_win: 0.2, p_lose: 0.3, call: null }],
                questions: [{ node_id: 'c1', question: 'Does the FTC issue a second request?', status: 'live', resolve_by: '2027-02-28', given: { node_id: 'n1', option: 'strikes' },
                    options: [{ key: 'yes', label: 'Yes', p: 0.3, first: 0.5, effects: [{ symbol: 'CRWD', direction: 'down', bucket: 'medium' }] }, { key: 'no', label: 'No', p: 0.7, first: 0.5, effects: [] }] }],
                network: [{ node_id: 'n2', option: 'rises', effects: [{ symbol: 'ZS', direction: 'down', bucket: 'small' }] }] },
            { key: 'ind:x', kind: 'ind', source: 'call', status: 'closed', closed_why: 'neither called nor flagged for 2 weeks', name: 'Mortgage REITs', opened_on: '2026-11-09', companies: [], questions: [] },
        ] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Companies' }))
        await flush()
        expect(screen.getByText(/CRWD wins 70%/)).toBeTruthy()
        expect(screen.getByText('the target')).toBeTruthy()
        expect(screen.getByText(/closed: neither called nor flagged/)).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: /CRWD CrowdStrike · a big event/ }))
        expect(screen.getByText('Does the FTC issue a second request?')).toBeTruthy()
        expect(screen.getByText(/If “Does the US strike Iran\?” → Strikes/)).toBeTruthy()
        expect(screen.getByText(/Yes 30% \(was 50%\)/)).toBeTruthy()
        expect(screen.getByText(/Yes: CRWD down medium/)).toBeTruthy()
        expect(screen.getByText(/set a company apart from its industry/)).toBeTruthy()
        expect(screen.getByText(/“Does inflation rise again\?” → Rises/)).toBeTruthy()
    })

    it('what if: an answer taken as happened — the chain, what moves, the companies, what to watch', async () => {
        situationService.scenario.mockResolvedValue({ chain: 'A strike lifts oil; airlines lose.', watch: ['carrier moves'], branch: {},
            moved: [{ name: 'Airlines', toward: 'lose', before: { p_win: 0.2, p_lose: 0.2 }, after: { p_win: 0.1, p_lose: 0.7 } }], companies: [{ name: 'DAL', toward: 'lose', before: { p_win: 0, p_lose: 0.3 }, after: { p_win: 0, p_lose: 0.8 } }] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Questions' }))
        fireEvent.click(screen.getByText('Does the US strike Iran?'))
        await flush()
        fireEvent.click(screen.getByRole('button', { name: 'Strikes' }))
        await flush()
        expect(situationService.scenario).toHaveBeenCalledWith('n1', 'strikes')
        expect(screen.getByText('A strike lifts oil; airlines lose.')).toBeTruthy()
        expect(screen.getByText(/Airlines lose 20% → 70%/)).toBeTruthy()
        expect(screen.getByText(/DAL lose 30% → 80%/)).toBeTruthy()
        expect(screen.getByText('Watch:').parentElement.textContent).toBe('Watch: carrier moves')
    })

    it('the network\'s flags of the week on the Updates tab', async () => {
        situationService.getFlags.mockResolvedValue({ as_of: '2026-11-27', flags: [{ kind: 'move', line: 'Homebuilding: chance to lose 20% → 41%, moving toward a loss.' }, { kind: 'below', line: 'Advertising: earnings beats at 10 of 12.' }] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        await flush()
        expect(screen.getByText(/The network’s flags · 2026-11-27/)).toBeTruthy()
        expect(screen.getByText(/moving toward a loss/)).toBeTruthy()
        expect(screen.getByText('From below')).toBeTruthy()
    })

    it('the market: its own table and calls, apart from the industries', async () => {
        situationService.getLatest.mockResolvedValue({ ...run, industries: [...run.industries, { level: 'market', code: 'M_SPY', name: 'S&P 500 (SPY)', p_win: 0.12, p_lose: 0.64, bucket: 'medium', agreement: 0.9, paths: [] }] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Industries' }))
        await flush()
        expect(screen.getByText('The market')).toBeTruthy()
        expect(screen.getByText(/S&P 500 \(SPY\) pushed down 64%/)).toBeTruthy()
        expect(screen.getByText(/NOT the chance its price rises or falls/)).toBeTruthy()
        expect(screen.getByText(/^Oil & Gas wins 62%$/)).toBeTruthy()
    })

    it('companies: none open yet says so', async () => {
        situationService.getCompanies.mockResolvedValue({ parts: [] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Companies' }))
        await flush()
        expect(screen.getByText(/No company part is open yet/)).toBeTruthy()
    })

    it('fetches nothing while closed', () => {
        render(<SituationPanel />)
        expect(situationService.getLatest).not.toHaveBeenCalled()
    })

    it('opens on the network: the dated state, the connections between trees, a diagram per tree', async () => {
        await open()
        expect(screen.getByText(/weekly run of 2025-01-14/)).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: /Regime/ }))
        expect(screen.getByText(/10-year 4.79%/)).toBeTruthy()
        expect(screen.getByLabelText('Connections between the trees').textContent).toMatch(/Strikes raises Rises/)
        expect(screen.getByLabelText('The Geopolitics tree')).toBeTruthy()
    })

    it('questions: numbers, reasoning, links and history; the admin can override', async () => {
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Questions' }))
        fireEvent.click(screen.getByText('Does the US strike Iran?'))
        await flush()
        expect(screen.getByText(/Talks stall/)).toBeTruthy()
        expect(screen.getByText(/2025-01-07 · build: Strikes 20% \/ Standoff 80%/)).toBeTruthy()
        expect(screen.getByText(/Signpost for “Strikes”: carrier moves/)).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Override these numbers' }))
        fireEvent.change(screen.getByLabelText(/Strikes/), { target: { value: '50' } })
        fireEvent.change(screen.getByLabelText(/Standoff/), { target: { value: '50' } })
        fireEvent.click(screen.getByRole('button', { name: 'Save my numbers' }))
        await flush()
        expect(situationService.override).toHaveBeenCalledWith('n1', { strikes: 0.5, standoff: 0.5 })
    })

    it('a wrong answer: the admin reopens an answered question, with a reason; no button on an open one', async () => {
        const answered = { node_id: 'n3', tree: 'geopolitics', question: 'Is there a strike on Iran by May?', status: 'resolved', kind: 'settled', set_by: 'llm', woken: [],
            resolved: { option: 'yes', on: '2025-01-13' }, options: [{ key: 'yes', label: 'Yes', p: 1 }, { key: 'no', label: 'No', p: 0 }] }
        situationService.getLatest.mockResolvedValue({ ...run, nodes: [...run.nodes, answered] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Questions' }))
        fireEvent.click(screen.getByText('Does the US strike Iran?'))
        await flush()
        expect(screen.queryByRole('button', { name: /reopen/ })).toBeNull()
        fireEvent.click(screen.getByText('Is there a strike on Iran by May?'))
        await flush()
        fireEvent.click(screen.getByRole('button', { name: 'The answer is wrong — reopen' }))
        expect(screen.getByRole('button', { name: 'Reopen this question' }).disabled).toBe(true)
        fireEvent.change(screen.getByLabelText('Why the answer is wrong'), { target: { value: 'No new strike: the war was already running' } })
        fireEvent.click(screen.getByRole('button', { name: 'Reopen this question' }))
        await flush()
        expect(situationService.reopen).toHaveBeenCalledWith('n3', 'No new strike: the war was already running')
        expect(screen.getByText(/Reopened/)).toBeTruthy()
    })

    it('run now: the admin only, after a confirm; a running one is said', async () => {
        situationService.getLatest.mockResolvedValue({ ...run, canOverride: true })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        await flush()
        fireEvent.click(screen.getByRole('button', { name: /Fresh build/ }))
        expect(situationService.runNow).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'Run it' }))
        await flush()
        expect(situationService.runNow).toHaveBeenCalledWith('build')
        expect(screen.getByText(/Running now: Fresh build/)).toBeTruthy()
    })

    it('run now: not for a trader on the list', async () => {
        situationService.getLatest.mockResolvedValue({ ...run, canOverride: false })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        expect(screen.queryByRole('button', { name: /Run now/ })).toBeNull()
        expect(situationService.runStatus).not.toHaveBeenCalled()
    })

    it('themes: their own table and calls, apart from the industries, and the themes on file', async () => {
        situationService.getLatest.mockResolvedValueOnce({ ...run, industries: [...run.industries,
            { code: 'T_grid_equipment', level: 'theme', name: 'Grid equipment (theme)', p_win: 0.66, p_lose: 0.05, bucket: 'large', agreement: 0.9, paths: [{ node_id: 'n1', option: 'strikes', question: 'Does the US strike Iran?', label: 'Strikes', weight: 1 }] }] })
        situationService.getThemes.mockResolvedValueOnce({ themes: [
            { code: 'T_grid_equipment', name: 'Grid equipment', status: 'live', members: [{ symbol: 'ETN' }, { symbol: 'GEV' }], evidence: [{ date: '2026-11-20', text: 'Record backlogs' }] },
            { code: 'T_quantum', name: 'Quantum', status: 'proposed', members: [{ symbol: 'IONQ' }, { symbol: 'RGTI' }], evidence: [] },
            { code: 'T_old', name: 'Old', status: 'dropped', members: [], evidence: [] }] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Industries' }))
        await flush()
        expect(screen.getByText(/^Oil & Gas wins 62%$/)).toBeTruthy()
        expect(screen.getByText(/^Grid equipment wins 66%$/)).toBeTruthy()
        expect(screen.getAllByText('Grid equipment').length).toBe(2)
        expect(screen.getByText(/ETN, GEV/)).toBeTruthy()
        expect(screen.getByText('proposed')).toBeTruthy()
        expect(screen.queryByText('Old')).toBeNull()
    })

    it('industries: Near and Far are two tables', async () => {
        const row = run.industries[0]
        situationService.getLatest.mockResolvedValue({ ...run, industries: [{ ...row, far: { p_win: 0, p_lose: 0, bucket: 'small', agreement: null, paths: [] } }, { ...row, code: 'GOLD', name: 'Gold', p_win: 0, p_lose: 0, paths: [], far: { p_win: 0.7, p_lose: 0, bucket: 'medium', agreement: 1, paths: row.paths } }] })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Industries' }))
        expect(screen.queryByText('Gold')).toBeNull()
        fireEvent.click(screen.getByRole('tab', { name: /Far/ }))
        expect(screen.getByText('Gold')).toBeTruthy()
        expect(screen.queryByText('Oil & Gas')).toBeNull()
    })

    it('industries: the calls at 60%+, the would-be entries, the branches behind', async () => {
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Industries' }))
        expect(screen.getByText(/Oil & Gas wins 62%/)).toBeTruthy()
        expect(screen.getByText(/Gold win ≥ 70%/)).toBeTruthy()
        fireEvent.click(screen.getByText('Oil & Gas'))
        expect(screen.getByText(/“Does the US strike Iran\?” \(by 2025-03-31\) → Strikes: helps/)).toBeTruthy()
        expect(screen.getByText(/Size is how big the average push/)).toBeTruthy()
    })

    it('updates and the scorecard', async () => {
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        expect(screen.getByText(/Russia oil sanctions/)).toBeTruthy()
        expect(screen.getByText(/3 considered · 2 open · 0 settled · 0 resolved · 1 dropped/)).toBeTruthy()
        fireEvent.click(screen.getByRole('tab', { name: 'Scorecard' }))
        await flush()
        expect(screen.getByText(/not passed/)).toBeTruthy()
    })

    it('the layers: a picker when a sector has questions; a sector shows its own state and the macro questions linked to it', async () => {
        const promoted = { node_id: 'p1', tree: 'ai_capex', layer: 'macro', origin: '45', question: 'Do hyperscalers cut capex?', status: 'live', kind: 'open', set_by: 'llm', woken: [],
            options: [{ key: 'yes', label: 'Cut', p: 0.3 }, { key: 'no', label: 'Hold', p: 0.7 }] }
        const health = { node_id: 'h1', tree: 'drug_pricing', layer: '35', question: 'Does the MFN rule take effect?', status: 'live', kind: 'open', set_by: 'llm', woken: [],
            options: [{ key: 'yes', label: 'Takes effect', p: 0.4 }, { key: 'no', label: 'Blocked', p: 0.6 }] }
        situationService.getLatest.mockResolvedValueOnce({
            ...run, nodes: [...run.nodes, health, promoted],
            links: [...run.links, { from: { node_id: 'n2', option: 'rises' }, to: { node_id: 'h1', option: 'no' }, shift: 0.4 }],
            sector_states: [{ sector: '35', as_of: '2025-01-14', sections: { backdrop: [], prices: [{ text: 'Biotechnology: against the S&P 3m -5.0%', tag: 'fact', source: 'engine', as_of: '2025-01-13' }], news: [], policy: [], calendar: [] } }],
            industries: [{ ...run.industries[0], macro: { p_win: 0.55, p_lose: 0.1 } }],
            dropped: { ...run.dropped, dropped: [...run.dropped.dropped, { question: 'PBM reform?', reason: 'cap', layer: '35', flagged: true }] },
        })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: /Health Care/ }))
        expect(screen.getByText(/Health Care · its state · 2025-01-14/)).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: /Prices/ }))
        expect(screen.getByText(/Biotechnology: against the S&P/)).toBeTruthy()
        expect(screen.getByLabelText('The Health Care · Drug pricing tree')).toBeTruthy()
        expect(screen.getByLabelText('Connections between the trees').textContent).toMatch(/Rises raises Blocked/)
        fireEvent.click(screen.getByRole('tab', { name: 'Questions' }))
        expect(screen.getByText('Does the MFN rule take effect?')).toBeTruthy()
        expect(screen.queryByText('Does the US strike Iran?')).toBeNull()
        fireEvent.click(screen.getByRole('tab', { name: /^Macro/ }))
        expect(screen.getByText('from Information Technology')).toBeTruthy()
        fireEvent.click(screen.getByRole('tab', { name: 'Industries' }))
        expect(screen.getByText('55% / 10%')).toBeTruthy()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        expect(screen.getByText(/Dropped by layer: Macro 1 · Health Care 1/)).toBeTruthy()
        expect(screen.getByText(/\[Health Care\] PBM reform\?/)).toBeTruthy()
    })

    it('the outcomes review, a resolution not foreseen, a routed story and the scorecard count', async () => {
        const resolvedCeo = { node_id: 'c1', tree: 'tech', question: 'Does Nvidia name a permanent CEO?', status: 'resolved', kind: 'open', set_by: 'llm', woken: [],
            resolved: { option: 'huang_returns', unforeseen: true }, options: [{ key: 'yes', label: 'Yes', p: 0 }, { key: 'no', label: 'No', p: 0 }, { key: 'huang_returns', label: 'Huang returns', p: 1 }] }
        situationService.getLatest.mockResolvedValueOnce({
            ...run, nodes: [...run.nodes, resolvedCeo],
            run: { ...run.run, stats: { ...run.run.stats, unforeseen: ['c1'], outcomes: { ran: true, added: [{ node_id: 'n1', option: 'limited', label: 'A limited strike' }], reworded: [], skipped: [] } } },
            outside: [{ event_id: 'o1', date: '2025-01-14', text: 'A 10% card rate cap', industries: ['card issuers'], sectors: ['40'], routed_to: ['40'] }],
        })
        situationService.getScorecard.mockResolvedValueOnce({ started_on: '2025-01-07', runs: 2, nodes: { all: { questions: 1 }, roy: { questions: 0 }, overridden: {}, accepted: {} }, unforeseen: { questions: 1, of: 1 },
            industries: { m6: { n: 0 } }, control: { m6: {} }, verdict: { months: 0.2, pass: false, checks: { '1_brier_beats_equal_odds': false } } })
        await open()
        fireEvent.click(screen.getByRole('tab', { name: 'Updates' }))
        expect(screen.getByText(/The outcomes review: added “?"?A limited strike"?”? to Does the US strike Iran\?/)).toBeTruthy()
        expect(screen.getByText(/⚑ Not foreseen: Does Nvidia name a permanent CEO\?/)).toBeTruthy()
        expect(screen.getByText(/sent to Financials/)).toBeTruthy()
        fireEvent.click(screen.getByRole('tab', { name: 'Scorecard' }))
        await flush()
        expect(screen.getByText(/Not foreseen: 1 of 1 resolved questions/)).toBeTruthy()
    })

    it('a network not built yet says so; a failed read offers a retry', async () => {
        situationService.getLatest.mockResolvedValueOnce({ run: null, runs: [] })
        await open()
        expect(screen.getByText(/has not been built yet/)).toBeTruthy()
        cleanup(); closePanel()
        situationService.getLatest.mockRejectedValueOnce(new Error('boom'))
        await open()
        expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    })
})
