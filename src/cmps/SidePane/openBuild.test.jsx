import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'

// AN OPEN BUILD STAYS OPEN UNTIL THE USER PRESSES ONE OF ITS BUTTONS (Roy, 2026-12-02 — modes-and-builders.md M20): its
// pane cannot be closed or hidden, its buttons are in the pane while the user is with Axl (never twice in one view), and a
// build with nothing on the table yet can still be dismissed.

let handheld = false
vi.mock('../EntityCard/entityPopup.js', () => ({ isHandheld: () => handheld }))

const { SidePane } = await import('./SidePane.jsx')
const { PaneToggle } = await import('./PaneToggle.jsx')
const { BuildActions } = await import('./BuildActions.jsx')
const { ChatActionSlot } = await import('./ChatActions.jsx')
const { _resetSidePane, sidePaneState, openSurface, collapsePane, expandPane } = await import('./sidePane.store.js')
const { openBuildOf, openBuilds, buildOpenNotice, dismissAction, buttonsInPane, GUARDED } = await import('./buildStatus.js')
const { barBuild } = await import('../ChatTimeline/buildSummary.utils.js')

const Mentor = () => <p>mentor surface</p>
const Atlas  = () => <p>atlas surface</p>
const surfaces = { mentor: Mentor, portfolio: Atlas }
const build = (over = {}) => ({ id: 'b1', status: 'building', title: 'Growth book', since: 1, ...over })
const sessionWith = (b, over = {}) => ({
    sessionId: 's1', floor: 'axl', rows: [], agentState: { portfolio: { build: b } },
    commit: vi.fn(async () => ({ ok: true, result: {} })), reworkBuild: vi.fn(async () => ({ ok: true })), ...over,
})

beforeEach(() => { handheld = false; _resetSidePane(); vi.spyOn(window, 'confirm').mockReturnValue(true) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the open-build helper', () => {
    it('any status is open, for the two builders only; the notice names what it builds', () => {
        // The analyst left on 2026-12-05 with his desk: an old build of his holds nobody.
        expect(GUARDED).toEqual(['mentor', 'portfolio'])
        for (const status of ['queued', 'building', 'awaiting', 'ready', 'declined', 'failed']) expect(openBuildOf({ mentor: { build: { status } } }, 'mentor')).toBeTruthy()
        expect(openBuildOf({ forecast: { build: { status: 'ready' } } }, 'forecast')).toBe(null)
        expect(openBuilds({ analyst: { build: {} }, mentor: { build: {} }, forecast: { build: {} } })).toEqual(['mentor'])
        expect(buildOpenNotice('mentor')).toBe('Finish the open setup build first — Generate or Dismiss it')
        expect(buildOpenNotice('portfolio')).toBe('Finish the open portfolio build first — Generate or Dismiss it')
        expect(dismissAction({ editing: { kind: 'setup' } })).toBe('later')
        expect(dismissAction({ draft: {} })).toBe('discard')
    })

    it("the buttons show once: the chat's bar on the builder's own floor for ready / declined / failed, the pane everywhere else", () => {
        expect(buttonsInPane('portfolio', build({ status: 'ready' }), 'axl')).toBe(true)
        expect(buttonsInPane('portfolio', build({ status: 'ready' }), 'portfolio')).toBe(false)
        expect(buttonsInPane('portfolio', build({ status: 'building' }), 'portfolio')).toBe(true)
        expect(barBuild({ portfolio: { build: build({ status: 'ready' }) } }, 'axl')).toBe(null)
        expect(barBuild({ portfolio: { build: build({ status: 'ready' }) } }, 'portfolio').agent).toBe('portfolio')
        expect(barBuild({ forecast: { build: build({ status: 'ready' }) } }, 'axl').agent).toBe('forecast')
    })
})

describe('the pane of an open build (desktop)', () => {
    it('comes up on its own — a reload, nothing followed — and offers no tab ×, no ✕, no Esc', () => {
        render(<SidePane session={sessionWith(build())} surfaces={surfaces} />)
        expect(sidePaneState().tabs).toEqual(['portfolio'])
        expect(screen.getByText('atlas surface')).toBeTruthy()
        expect(screen.queryByRole('button', { name: 'Close Portfolio' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
        fireEvent.keyDown(document, { key: 'Escape' })
        expect(sidePaneState().tabs).toEqual(['portfolio'])
    })

    it('another desk\'s tab beside it still closes; the open build\'s does not', () => {
        render(<SidePane session={sessionWith(build(), { floor: 'mentor' })} surfaces={surfaces} />)
        expect(screen.getByRole('button', { name: 'Close Trader' })).toBeTruthy()
        expect(screen.queryByRole('button', { name: 'Close Portfolio' })).toBeNull()
    })

    it('the build dismissed → the pane is the user\'s to close again', () => {
        const { rerender } = render(<SidePane session={sessionWith(build())} surfaces={surfaces} />)
        rerender(<SidePane session={sessionWith(undefined)} surfaces={surfaces} />)
        fireEvent.click(screen.getByRole('button', { name: 'Close' }))
        expect(sidePaneState().tabs).toEqual([])
    })

    it('the chat header offers no "Hide …" over it', () => {
        act(() => openSurface('portfolio'))
        render(<PaneToggle floor="axl" surfaces={surfaces} agentState={{ portfolio: { build: build() } }} />)
        expect(screen.queryByRole('button')).toBeNull()
        cleanup()
        render(<PaneToggle floor="axl" surfaces={surfaces} agentState={{}} />)
        expect(screen.getByRole('button', { name: 'Hide Portfolio' })).toBeTruthy()
    })
})

describe('on a phone', () => {
    it('it may sit LOWERED — never gone: the "Show …" toggle with its dot stays, and the build\'s bar is reachable', () => {
        handheld = true
        const { container } = render(<><ChatActionSlot /><SidePane session={sessionWith(build({ status: 'ready', readyAt: Date.now() }))} surfaces={surfaces} /></>)
        expect(sidePaneState().tabs).toEqual(['portfolio'])
        expect(sidePaneState().collapsed).toBe(true)
        // The sheet is down (unmounted) — the build's buttons are under the chat all the same.
        const slot = container.querySelector('.chat-actions')
        expect(slot.querySelector('button')?.textContent).toBe('Confirm')
        expect([...slot.querySelectorAll('button')].map(b => b.textContent)).toEqual(['Confirm', 'Change', 'Dismiss'])
        // Raised, its ✕ is a LOWER — the sheet goes down, the build's pane stays.
        act(() => expandPane())
        expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Close Portfolio' })).toBeNull()
        fireEvent.click(screen.getByRole('button', { name: 'Lower' }))
        expect(sidePaneState()).toMatchObject({ tabs: ['portfolio'], collapsed: true })
        act(() => collapsePane())
        expect(sidePaneState().tabs).toEqual(['portfolio'])
        cleanup()
        render(<PaneToggle floor="axl" surfaces={surfaces} agentState={{ portfolio: { build: build() } }} />)
        const show = screen.getByRole('button', { name: 'Show Portfolio' })
        expect(show.className).toContain('has-work')
    })
})

describe("the build's buttons in its pane", () => {
    it('while the user is with Axl: a build at work has Dismiss — the session\'s discard', async () => {
        const s = sessionWith(build())
        render(<SidePane session={s} surfaces={surfaces} />)
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })) })
        expect(s.commit).toHaveBeenCalledWith('portfolio', 'discard')
    })

    it('a REVISION being built is dismissed with Later — the saved item is left as it was', async () => {
        const s = sessionWith(build(), { agentState: { mentor: { editing: { kind: 'setup', entityId: 's1' }, build: build({ title: 'MSFT trade' }) } } })
        render(<BuildActions agent="mentor" build={s.agentState.mentor.build} session={s} />)
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })) })
        expect(s.commit).toHaveBeenCalledWith('mentor', 'later')
    })

    it('ready: Confirm with the marked accounts, Change, Dismiss; failed: Retry and Dismiss (dropped)', async () => {
        const s = sessionWith(build({ status: 'ready', readyAt: Date.now() }))
        const onSaved = vi.fn()
        render(<BuildActions agent="portfolio" build={s.agentState.portfolio.build} session={s} deskProps={{ accounts: [{ id: 'p1' }], mainAccountId: 'p1', onSaved }} />)
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Confirm' })) })
        expect(s.commit).toHaveBeenCalledWith('portfolio', 'generate', { accounts: [{ id: 'p1' }], mainAccountId: 'p1' })
        expect(onSaved).toHaveBeenCalled()
        expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy()
        cleanup()
        const f = sessionWith(build({ status: 'failed' }))
        render(<BuildActions agent="portfolio" build={f.agentState.portfolio.build} session={f} />)
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry' })) })
        expect(f.reworkBuild).toHaveBeenCalledWith('portfolio', 'retry')
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })) })
        expect(f.reworkBuild).toHaveBeenCalledWith('portfolio', 'drop')
    })

    it("on the builder's own floor a ready build's buttons are the chat's — the pane shows none", () => {
        render(<SidePane session={sessionWith(build({ status: 'ready', readyAt: Date.now() }), { floor: 'portfolio' })} surfaces={surfaces} />)
        expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
        expect(screen.queryByRole('button', { name: 'Dismiss' })).toBeNull()
    })

    it('a Dismiss the user takes back does nothing', async () => {
        window.confirm.mockReturnValue(false)
        const s = sessionWith(build())
        render(<BuildActions agent="portfolio" build={s.agentState.portfolio.build} session={s} />)
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })) })
        expect(s.commit).not.toHaveBeenCalled()
    })
})
