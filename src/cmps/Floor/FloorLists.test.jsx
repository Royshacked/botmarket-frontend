import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, within, act } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { FloorLists } from './FloorLists.jsx'
import { closePanel } from '../DetailPanel/detailPanel.store.js'

// FloorLists renders the Forecast view, which calls useAuth();
// unprovided it is null and the destructure throws. See testUtils/authStub.js.
vi.mock('../../context/AuthContext.jsx', async (orig) => {
    const { authModule } = await import('../../testUtils/authStub.js')
    return authModule(await orig())
})

// The Forecast view desk mounts ForecastViewPanel, which reads the view when it opens — mocked for the same reason.
vi.mock('../../services/forecast/forecast.service.remote.js', () => ({
    forecastService: { getForecast: vi.fn(async () => ({ run: null })), getLists: vi.fn(async () => ({ swing: [], long_term: [] })), getIndustry: vi.fn(async () => null), getCompany: vi.fn(async () => null), writeNote: vi.fn(), getBook: vi.fn(async () => ({ asof: null, swing: [], long_term: [], picks: null, record: {} })), getEcho: vi.fn(async () => ({ events: [], report: null })), getEchoEvent: vi.fn(async () => null), getHeat: vi.fn(async () => ({ date: null, heating: [], cooling: [], none_why: null })), getNetwork: vi.fn(async () => ({ week: null })), getEntity: vi.fn(async () => null), getList: vi.fn(async () => []) },
}))
// Pythia's board (still mounted until her sleep, forecast-view.md step 5) reads the strategy service.
vi.mock('../../services/strategy/strategy.service.remote.js', () => ({
    strategyService: {
        getForecastMap: vi.fn(async () => ({ asof: null, tiles: [], unmapped: [], covered_at: {} })),
        getIndustryCompanies: vi.fn(async () => ({ companies: [] })),
        getAssessmentDetail: vi.fn(async () => null),
    },
}))

// The Calendar desk mounts CalendarPanel, which reads the month when it opens — never over the wire
// from a unit test (CR 2026-10-14: one case was making a real request and passing on its failure).
vi.mock('../../services/calendar/calendar.service.remote.js', () => ({
    calendarService: { getCounts: vi.fn(async () => ({ days: {} })), getDay: vi.fn(async () => ({ earnings: [], fed: [], ipo: [] })) },
}))

// The Floor's right column is an ACCORDION — one desk open at a time. That rule is the whole
// reason the column stays readable at four desks, and it is the kind of thing that silently
// regresses into "all open" the first time someone adds a fifth.

afterEach(() => { cleanup(); vi.restoreAllMocks(); closePanel() })

// Every case here is kind-blind; `setup` is the trade row that carries them.
const setup  = (over = {}) => ({ id: 's1', asset: 'SPY',  direction: 'short', status: 'waiting', ...over })
const setup2 = (over = {}) => setup({ id: 's2', asset: 'NVDA', ...over })

// The desk HEADER — the strip's chip carries the same name while a desk is open.
const deskBtn = name => {
    const heads = screen.getAllByRole('button', { name: new RegExp(name, 'i') })
        .filter(b => b.classList.contains('floor-desk__head'))
    if (heads.length !== 1) throw new Error(`expected one desk header for ${name}, got ${heads.length}`)
    return heads[0]
}

describe('FloorLists', () => {
    it('renders all four desks', () => {
        render(<FloorLists />)
        for (const label of ['Your trades', 'Your portfolios', 'Awaiting orders']) {
            expect(deskBtn(label)).toBeTruthy()
        }
    })

    // A refresh must not pick a desk for the reader: the column lands as a table of contents.
    it('opens no desk by default', () => {
        render(<FloorLists setups={[setup2()]} coverage={[{ symbol: 'AAPL', status: 'active' }]} />)
        for (const label of ['Your trades', 'Your portfolios', 'Awaiting orders']) {
            expect(deskBtn(label).getAttribute('aria-expanded')).toBe('false')
        }
    })

    it('opening one desk closes the one that was open', () => {
        render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
        fireEvent.click(deskBtn('Your portfolios'))
        expect(deskBtn('Your portfolios').getAttribute('aria-expanded')).toBe('true')
        expect(deskBtn('Your trades').getAttribute('aria-expanded')).toBe('false')
    })

    // All-closed is a legitimate state: the column becomes a table of contents.
    it('clicking the open desk closes it, leaving all four collapsed', () => {
        render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
        fireEvent.click(deskBtn('Your trades'))
        for (const label of ['Your trades', 'Your portfolios', 'Awaiting orders']) {
            expect(deskBtn(label).getAttribute('aria-expanded')).toBe('false')
        }
    })

    // With every desk closed the COLUMN scrolls, and the "Lists" header must not scroll off with
    // the desk buttons (Roy, 2026-10-14). jsdom can't scroll, so guard the rule itself.
    it('pins the column header while the closed desks scroll', () => {
        const css = readFileSync(resolve(__dirname, 'Floor.scss'), 'utf8')
        const column = css.slice(css.indexOf('.floor-lists {'), css.indexOf('.floor-strip {'))
        expect(column).toMatch(/>\s*\.floor-sec\s*\{[^}]*position:\s*sticky[^}]*top:\s*0/)
    })

    // Axl's <show> reaches every list (Roy, 2026-10-22: "the user should be able to see all lists through Axl") —
    // including the three with no header of their own in the column until they are open.
    describe('every list opens from an outside ask', () => {
        const name = () => screen.getByRole('dialog').getAttribute('aria-label')
        // The Menu (Roy, 2026-10-23): Positions is the first list, always there.
        it('positions — the book in a window, first in the Menu', () => {
            render(<FloorLists book={{ positions: [], loading: false }} deskRequest={{ key: 'positions' }} />)
            expect(name()).toBe('Positions')
            expect(screen.getByText('No open positions.')).toBeTruthy()
            expect(deskBtn('Positions').getAttribute('aria-expanded')).toBe('true')
            act(() => closePanel())
            expect(deskBtn('Positions').getAttribute('aria-expanded'), 'still in the Menu once closed').toBe('false')
        })
        // Pythia sleeps (2026-11-28, forecast-view.md): her board opens from nowhere, not even an outside ask.
        it('the forecast board is asleep — an ask for it opens nothing', () => {
            render(<FloorLists assessments={{ assessments: [], record: null }} deskRequest={{ key: 'board' }} />)
            expect(screen.queryByRole('dialog')).toBeNull()
        })
        // Roy, 2026-10-31: "we dont need anymore the research queue mechanism and list".
        it('the research queue is no list — not even for an admin', () => {
            render(<FloorLists isAdmin deskRequest={{ key: 'research_queue' }} />)
            expect(screen.queryByRole('dialog')).toBeNull()
        })
    })

    // Every list opens in the DETAIL WINDOW over the chat (Roy, 2026-10-22): the column is the launcher — a header opens
    // its list's window, the column itself never changes.
    describe('the column is a launcher', () => {
        it('a header opens its list in the window; another header switches; its own header closes it', () => {
            render(<FloorLists setups={[setup2()]} />)
            fireEvent.click(deskBtn('Your trades'))
            expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Your trades')
            expect(deskBtn('Your trades').getAttribute('aria-expanded')).toBe('true')
            expect(deskBtn('Your trades').getAttribute('aria-haspopup')).toBe('dialog')
            fireEvent.click(deskBtn('Your portfolios'))
            expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Your portfolios')
            expect(deskBtn('Your trades').getAttribute('aria-expanded')).toBe('false')
            fireEvent.click(deskBtn('Your portfolios'))
            expect(screen.queryByRole('dialog')).toBeNull()
        })

        it('opening a list never folds the column — every header and its count stay in place, and no strip', () => {
            const { container } = render(<FloorLists setups={[setup2()]} queued={[{ id: 'q1' }, { id: 'q2' }]} initialDesk="trade" />)
            expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Your trades')
            expect(container.querySelector('.floor-desk--folded')).toBeNull()
            expect(container.querySelector('.floor-lists').className).not.toMatch(/floor-lists--focused/)
            expect(screen.queryByRole('navigation', { name: 'Desks' })).toBeNull()
            expect(within(deskBtn('Awaiting orders')).getByText('(2)')).toBeTruthy()
        })

        // Roy, 2026-10-31: "the header style of calendar should be the header style of all the rest of the lists" — the
        // Calendar's thin bar (the name and the ✕), not the full header and not a bare corner ✕.
        it('a list window has the Calendar\'s thin bar — its name and a ✕, which closes it', () => {
            render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
            const dialog = screen.getByRole('dialog')
            expect(dialog.querySelector('.detail-panel__head')).toBeNull()
            expect(dialog.querySelector('.detail-panel__kicker')).toBeNull()
            expect(dialog.querySelector('.detail-panel__bar .detail-panel__bar-title').textContent).toBe('Your trades')
            expect(dialog.querySelector('.detail-panel__close--corner')).toBeNull()
            fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }))
            expect(screen.queryByRole('dialog')).toBeNull()
        })
    })

    // An empty desk stays where it is, dimmed — hiding it would move every header below it each
    // time a count crossed zero (Roy, 2026-10-14).
    describe('empty desks', () => {
        const deskOf = label => deskBtn(label).closest('.floor-desk')

        it('keeps an empty desk in the column, dimmed, and a full one not', () => {
            render(<FloorLists setups={[setup2()]} />)
            expect(deskOf('Your portfolios').className).toMatch(/floor-desk--empty/)
            expect(deskOf('Your trades').className).not.toMatch(/floor-desk--empty/)
        })

        it('never dims the uncounted desks — Calendar and the Forecast view', () => {
            render(<FloorLists />)
            expect(deskOf('Calendar').className).not.toMatch(/floor-desk--empty/)
            expect(deskOf('Analysis department').className).not.toMatch(/floor-desk--empty/)
        })

        it('says who fills an empty desk', () => {
            render(<FloorLists initialDesk="portfolio" />)
            expect(screen.getByText(/No portfolios yet — build one in the chat/)).toBeTruthy()
        })
    })

    // The open desk TAKES THE COLUMN — the other headers fold away so the list gets the full
    // height. They stay MOUNTED through it (that is what lets the column animate back into its
    // original order), so "gone" has to be asserted on the fold class, not on the DOM.
    describe('takeover', () => {

        // Closing puts every desk back — same components, same order as a fresh load.
        it('unfolds all of them in their original order when the desk closes', () => {
            const { container } = render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
            fireEvent.click(deskBtn('Your trades'))
            const desks = [...container.querySelectorAll('.floor-desk')]
            expect(desks.some(d => d.className.includes('floor-desk--folded'))).toBe(false)
            expect(desks.map(d => d.querySelector('.floor-desk__label').textContent))
                .toEqual(['For today', 'Positions', 'Awaiting orders', 'Your trades', 'Your portfolios',
                          'Calendar', 'Analysis department'])
        })

        // The admin's Research queue went 2026-10-31; Events radar was deleted with the Aether event board 2026-11-18.
        it('an admin has no Events radar and no Research queue', () => {
            const { container } = render(<FloorLists isAdmin />)
            const labels = [...container.querySelectorAll('.floor-desk__label')].map(l => l.textContent)
            expect(labels).not.toContain('Events radar')
            expect(labels).not.toContain('Research queue')
            expect(labels.at(-1)).toBe('Analysis department')
        })

        // A request for a desk that is not on screen must not fold the column around nothing.
        it('ignores an initial desk that is not on screen', () => {
            const { container } = render(<FloorLists initialDesk="no-such-desk" />)
            expect(container.querySelector('.floor-lists').className).not.toMatch(/floor-lists--focused/)
            expect(container.querySelector('.floor-desk--folded')).toBeNull()
            expect(screen.queryByRole('navigation', { name: 'Desks' })).toBeNull()
        })

        // The list has to be able to USE the height it just took: the open desk grows, and it is
        // the only child that does. `flex: 0 1 auto` here would leave a short list stranded at the
        // top with the reclaimed space empty below it.
        it('gives the open desk the leftover column height', () => {
            const css = readFileSync(resolve(__dirname, 'Floor.scss'), 'utf8')
            const open = css.slice(css.indexOf('&--open {'), css.indexOf('&--folded {'))
            expect(open).toMatch(/flex:\s*1 1 auto/)
        })
    })

    // The count is how many items are in the list, on every desk including this one. Readiness is
    // the ROW's business — counting only the pressable rows left the desk silent off-hours, which is
    // exactly when things are queued.
    describe('the queued count', () => {
        const q = (over = {}) => ({ id: 'q1', asset: 'NVDA', ready: true, action: { type: 'exit' }, ...over })

        it('counts every row waiting on the user, ready or not', () => {
            render(<FloorLists queued={[q(), q({ id: 'q2', ready: false }), q({ id: 'q3', ready: false })]} />)
            expect(within(deskBtn('Awaiting orders')).getByText('(3)')).toBeTruthy()
        })

        it('still shows a count off-hours, when NOTHING is ready yet', () => {
            // The regression this guards: two decisions queued for Monday used to render no badge at
            // all, so the desk looked as empty as one with nothing in it.
            render(<FloorLists queued={[q({ ready: false }), q({ id: 'q2', ready: false })]} />)
            expect(within(deskBtn('Awaiting orders')).getByText('(2)')).toBeTruthy()
        })

        it('leaves which rows are pressable to the rows themselves', () => {
            render(<FloorLists queued={[q({ ready: false })]} initialDesk="queued" />)
            expect(screen.getByText('waiting for the open')).toBeTruthy()
        })

        it('shows nothing at all when the queue is empty', () => {
            render(<FloorLists queued={[]} />)
            expect(within(deskBtn('Awaiting orders')).queryByText(/\(/)).toBeNull()
        })

        // The queued row is the ONE row in this column that must not truncate. Every other desk is a
        // doorway — a clipped value there is one click from being read in full — but a queued row has
        // nothing to open, so the sentence is the whole item. It was ellipsising: the only elastic
        // cell on a nowrap line, in a narrow column, next to two buttons that never shrink.
        // jsdom lays nothing out, so guard the rules that make it wrap.
        it('lets a queued row wrap rather than clipping the sentence', () => {
            const css  = readFileSync(resolve(process.cwd(), 'src/cmps/Floor/Floor.scss'), 'utf8')
            const line = css.slice(css.indexOf('.floor-queued {'), css.indexOf('.floor-desk__body .floor-rowhost'))
            const row  = css.slice(css.indexOf('.floor-desk__body .floor-rowhost:has(.floor-queued__line)'))

            expect(row).toMatch(/flex-wrap:\s*wrap/)
            // The sentence keeps a floor, so the tail wraps under it instead of shaving it to a ribbon.
            expect(line).toMatch(/&__line\s*\{[^}]*min-width:\s*14ch/)
            // …and none of the three truncation rules came back.
            expect(line).not.toMatch(/&__line\s*\{[^}]*text-overflow/)
            expect(line).not.toMatch(/&__line\s*\{[^}]*white-space:\s*nowrap/)
        })
    })

    it('counts every trade row on the trading floor', () => {
        render(<FloorLists setups={[setup(), setup2(), setup({ id: 's3' })]} />)
        expect(within(deskBtn('Your trades')).getByText('(3)')).toBeTruthy()
    })

    it('hides the count when a desk is empty rather than showing a zero', () => {
        render(<FloorLists />)
        expect(within(deskBtn('Your portfolios')).queryByText('0')).toBeNull()
    })

    it('merges the trade rows into one list, each labelled by kind', () => {
        // The per-row kind label reads as redundant with one kind and is kept deliberately: a
        // second trade kind is the expected case here, not a special one.
        render(<FloorLists setups={[setup2(), setup()]} initialDesk="trade" />)
        expect(screen.getByText('NVDA')).toBeTruthy()
        expect(screen.getByText('SPY')).toBeTruthy()
        expect(screen.getAllByText('setup').length).toBe(2)
    })

    it('two rows on one name say what tells them apart — type and day (drive:all, 2026-11-17)', () => {
        render(<FloorLists initialDesk="trade" setups={[
            setup({ id: 'a', type: 'intraday', savedAt: new Date(2026, 10, 17, 10, 0).getTime() }),
            setup({ id: 'b', type: 'swing',    savedAt: new Date(2026, 10, 12, 16, 30).getTime() }),
        ]} />)
        expect(screen.getByText('· intraday · Nov 17, 10:00')).toBeTruthy()
        expect(screen.getByText('· swing · Nov 12, 16:30')).toBeTruthy()
    })

    // Urgency order, not ladder order — a row awaiting confirm must sit above a live position.
    it('orders lifecycle groups most-urgent first', () => {
        render(<FloorLists
            setups={[setup({ id: 's1', asset: 'AAA', status: 'waiting' }),
                     setup({ id: 's2', asset: 'BBB', status: 'hit' }),
                     setup({ id: 's3', asset: 'CCC', status: 'long' })]}
            initialDesk="trade"
        />)
        const labels = [...document.querySelectorAll('.floor-grp__label')].map(n => n.textContent)
        expect(labels).toEqual(['Ready', 'In position', 'Not watched'])
    })

    it('shows an empty state per desk instead of a blank body', () => {
        render(<FloorLists initialDesk="trade" />)
        expect(screen.getByText(/no setups/i)).toBeTruthy()
    })

    it('a row click opens that entity’s pop-out', () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null)
        render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
        fireEvent.click(screen.getByText('NVDA').closest('button'))
        expect(open).toHaveBeenCalledTimes(1)
        expect(open.mock.calls[0][0]).toContain('/setup/s2')
    })

    // A portfolio has no record of its own — it IS the set of ideas sharing a portfolioId — so the
    // holdings under it are those records, labelled as holdings rather than as ideas.
    it('expands a portfolio into its holdings', () => {
        const ideas = [
            { id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'looking', allocationRatio: 0.6 },
            { id: 'i2', portfolioId: 'p1', portfolioName: 'Core', asset: 'TLT', direction: 'long', status: 'waiting', allocationRatio: 0.4 },
        ]
        render(<FloorLists ideas={ideas} />)
        fireEvent.click(deskBtn('Your portfolios'))
        expect(screen.getByText('(2 holdings)')).toBeTruthy()
        expect(screen.queryByText('SPY')).toBeNull()

        fireEvent.click(screen.getByText('Core').closest('button'))
        expect(screen.getByText('SPY')).toBeTruthy()
        expect(screen.getByText('TLT')).toBeTruthy()
    })

    // allocationRatio is stored 0–1; showing it raw would read as "0.6%".
    it('renders a holding weight as a percentage', () => {
        const ideas = [{ id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'looking', allocationRatio: 0.6 }]
        render(<FloorLists ideas={ideas} />)
        fireEvent.click(deskBtn('Your portfolios'))
        fireEvent.click(screen.getByText('Core').closest('button'))
        expect(screen.getByText('60%')).toBeTruthy()
    })

    // `long` as a status means "in a live position", but printed next to the direction arrow it
    // reads as the arrow repeated in words.
    it('shows an in-position holding as a stage, not as a second copy of the direction', () => {
        const ideas = [{ id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'long', allocationRatio: 1 }]
        render(<FloorLists ideas={ideas} />)
        fireEvent.click(deskBtn('Your portfolios'))
        fireEvent.click(screen.getByText('Core').closest('button'))
        expect(screen.getByText('in position')).toBeTruthy()
        expect(screen.queryByText('long')).toBeNull()
    })

    it('a holding click opens that idea’s pop-out', () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null)
        const ideas = [{ id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'looking', allocationRatio: 1 }]
        render(<FloorLists ideas={ideas} />)
        fireEvent.click(deskBtn('Your portfolios'))
        fireEvent.click(screen.getByText('Core').closest('button'))
        fireEvent.click(screen.getByText('SPY').closest('button'))
        expect(open.mock.calls[0][0]).toContain('/idea/i1')
    })

    // THE FORECAST VIEW is a panel desk (2026-11-28; the heat map's since 2026-10-14): its header opens the view over the
    // chat, and a covered name is reached through it (ForecastViewPanel.test).
    it('the Forecast view header opens the view in the panel, not a list in the column', async () => {
        const { container } = render(<FloorLists />)
        const head = deskBtn('Analysis department')
        expect(head.getAttribute('aria-haspopup')).toBe('dialog')
        fireEvent.click(head)
        await act(async () => { await Promise.resolve() })
        expect(screen.getByRole('dialog', { name: 'Analysis' })).toBeTruthy()
        expect(container.querySelector('.floor-desk--open')).toBeNull()
        expect(head.getAttribute('aria-expanded')).toBe('true')
    })

    // Pythia's board is no longer reached from the Forecast view (Roy, 2026-11-28: the network replaces her; she sleeps
    // in forecast-view.md step 5): the view has no Board button.
    it('the Forecast view has no Board button — Pythia’s board is not reached from it', async () => {
        render(<FloorLists assessments={{ assessments: [], record: null }} />)
        fireEvent.click(deskBtn('Analysis department'))
        await act(async () => { await Promise.resolve() })
        expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Board' })).toBeNull()
    })

    it('has no "Analyst companies" desk any more', () => {
        render(<FloorLists isAdmin coverage={[{ symbol: 'AAPL', status: 'active' }]} />)
        expect(screen.queryByRole('button', { name: /Analyst companies/ })).toBeNull()
    })

    // (An old coverage card's ask since 2026-12-05 — the old coverage's thesis is no longer shown.)
    it('an outside ask for a company opens the Forecast view on that company', async () => {
        render(<FloorLists deskRequest={{ key: 'forecasts', symbol: 'AAPL' }} />)
        await act(async () => { await Promise.resolve() })
        const panel = screen.getByRole('dialog')
        expect(panel.querySelector('.detail-panel__title').textContent).toBe('AAPL')
    })

    // A COLLAPSED row is one line. jsdom lays nothing out, so this guards the rules that make it
    // one: the cells are multi-word ("strong buy", "thesis broken", "412 / 12M"), and a flex item
    // wraps at those spaces unless told not to — which the fixed row height then clips.
    it('pins a collapsed row to a single line', () => {
        const css = readFileSync(resolve(process.cwd(), 'src/cmps/Floor/Floor.scss'), 'utf8')
        const row = css.slice(css.indexOf('.floor-row {'), css.indexOf('.floor-rowhost'))
        // The ROW's own declarations, before the first nested cell — two cells carry a nowrap of
        // their own, so an unscoped match here would pass with the row's rule deleted.
        const base = row.slice(0, row.indexOf('\n    &'))

        expect(base).toMatch(/white-space:\s*nowrap/)
        // The fixed cells hold their width…
        expect(row).toMatch(/&__rating\s*\{[^}]*flex-shrink:\s*0/)
        expect(row).toMatch(/&__status\s*\{[^}]*flex-shrink:\s*0/)
        // …so the one elastic cell is what gives, and it truncates rather than wrapping.
        expect(row).toMatch(/\.price-target\s*\{[^}]*min-width:\s*0/)
        expect(row).toMatch(/\.price-target\s*\{[^}]*text-overflow:\s*ellipsis/)
    })

    // ── The calendar ──────────────────────────────────────────────────────────
    // Earnings / Fed / IPO were three week-long desks; since 2026-10-14 they are ONE Calendar desk
    // that opens a month grid in the detail panel (CalendarPanel has its own tests).
    describe('calendar desk', () => {
        it('is one Calendar desk — the three dated feeds are no longer desks of their own', () => {
            render(<FloorLists />)
            expect(deskBtn('Calendar')).toBeTruthy()
            for (const label of ['Earnings', 'Fed', 'IPO']) {
                expect(screen.queryByRole('button', { name: new RegExp(`^${label}`) })).toBeNull()
            }
        })

        it('opens the calendar window from its header, and closes it from the same header', () => {
            render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
            const head = deskBtn('Calendar')
            expect(head.getAttribute('aria-haspopup')).toBe('dialog')
            fireEvent.click(head)
            expect(screen.getByRole('dialog', { name: /20\d\d/ })).toBeTruthy()
            expect(head.getAttribute('aria-expanded')).toBe('true')
            expect(deskBtn('Your trades').getAttribute('aria-expanded')).toBe('false')
            fireEvent.click(head)
            expect(screen.queryByRole('dialog')).toBeNull()
        })

        it('opens its window when asked for as the initial one', () => {
            render(<FloorLists initialDesk="calendar" />)
            expect(screen.getByRole('dialog', { name: /20\d\d/ })).toBeTruthy()
        })

        // The house's industry views are a broadcast (2026-10-05): the board is for everyone, and only
        // authoring them — Pythia's desk — is admin-only.
        it('shows the Forecast view to everyone, trader and admin alike', () => {
            const { unmount } = render(<FloorLists />)
            expect(deskBtn('Analysis department')).toBeTruthy()
            unmount()
            render(<FloorLists isAdmin />)
            expect(deskBtn('Analysis department')).toBeTruthy()
        })

        // One flat run of desks — no "Admin" / "Calendar" captions (Roy, 2026-10-14).
        it('puts no group captions in the column', () => {
            const { container } = render(<FloorLists isAdmin />)
            expect(container.querySelector('.floor-lists__grp')).toBeNull()
            expect(screen.queryByText('Admin')).toBeNull()
        })

        // The board carries its own answered count; a desk count beside it would read as a second one.
        it('puts no count on the Forecast view', () => {
            render(<FloorLists isAdmin industries={[]} />)
            expect(within(deskBtn('Analysis department')).queryByText(/\(/)).toBeNull()
            expect(within(deskBtn('Calendar')).queryByText(/\(/)).toBeNull()
        })
    })

    // Which box scrolls is a CSS question, so jsdom can't measure it — but it is exactly the kind
    // of thing that regresses back to "put overflow on the container" the next time something
    // overflows. Guard the rules themselves, the way the row-actions reveal is guarded below.
    it('scrolls the open desk’s list, and the column only when every desk is shut', () => {
        // Read from disk: vitest stubs stylesheet imports, so `?raw` would hand back an empty string.
        const css    = readFileSync(resolve(process.cwd(), 'src/cmps/Floor/Floor.scss'), 'utf8')
        const column = css.slice(css.indexOf('.floor-lists {'), css.indexOf('.floor-desk {'))
        const desk   = css.slice(css.indexOf('.floor-desk {'))

        // Never sideways: a wide row must ellipsis, not push the column out of the viewport.
        expect(column).toMatch(/overflow-x:\s*hidden/)

        // The column's Y axis USED to be `hidden` outright, and this asserted that — a scrolling
        // column carries the "Lists" heading and the closed desk headers away with the rows, which
        // was the original complaint. It is `auto` now (3bbfa59) and that is deliberate: the desk
        // list has grown to eleven, so a fully-collapsed column of pure header buttons can be
        // taller than the viewport and would otherwise have unreachable desks at the bottom.
        //
        // The original complaint stays fixed by a different mechanism, which is the part worth
        // asserting: when a desk IS open every sibling collapses to max-height:0, so the column
        // content fits inside 100% height and the scrollbar never appears in that state.
        expect(column).toMatch(/overflow-y:\s*auto/)
        expect(desk).toMatch(/&--folded\s*\{[^}]*max-height:\s*0/)

        // The open desk is the only one allowed to shrink, so it absorbs every bit of overflow…
        // (it grows too, now that it takes the column — see the takeover cases above).
        expect(desk).toMatch(/&--open\s*\{[^}]*flex:\s*1 1 auto/)
        // …and its list is what actually scrolls. No height cap: the shrink already sized it.
        expect(desk).toMatch(/&__body\s*\{[^}]*overflow-y:\s*auto/)
        expect(desk).not.toMatch(/max-height:\s*60vh/)
    })
})

// ── Row actions ───────────────────────────────────────────────────────────────
// Edit/delete on the row are a second SURFACE onto the same entities, not a second set of rules
// about them: the same handlers, the same live-position locks, the same "a candidate isn't a
// record" line the rest of the app draws.

describe('FloorLists row actions', () => {
    it('offers edit and delete on a trading-floor row, wired to that entity', () => {
        const onEditSetup = vi.fn(), onDeleteSetup = vi.fn()
        render(<FloorLists setups={[setup()]} onEditSetup={onEditSetup} onDeleteSetup={onDeleteSetup} initialDesk="trade" />)

        fireEvent.click(screen.getByTitle('Edit setup in the chat'))
        fireEvent.click(screen.getByTitle('Delete setup'))
        expect(onEditSetup.mock.calls[0][0].id).toBe('s1')    // the setup itself — it seeds the chat
        // NB the setup contract hands the whole ENTITY to delete, not the bare id. Not a slip: SetupCard does the same, and the dialog it opens needs the doc.
        expect(onDeleteSetup.mock.calls[0][0].id).toBe('s1')
    })

    // The row opens a pop-out; the buttons on it must not.
    it('does not open the pop-out when an action is clicked', () => {
        const open = vi.spyOn(window, 'open').mockReturnValue(null)
        render(<FloorLists setups={[setup()]} onDeleteSetup={vi.fn()} initialDesk="trade" />)

        fireEvent.click(screen.getByTitle('Delete setup'))
        expect(open).not.toHaveBeenCalled()
    })

    // Past entry the plan can't be re-run in the chat — changes go through management cards — and
    // the bin is locked because the server refuses it (409 in_position) for every kind.
    it('drops the pencil and locks the bin once a trade is past entry', () => {
        render(<FloorLists setups={[setup({ status: 'long' })]} onEditSetup={vi.fn()} onDeleteSetup={vi.fn()} initialDesk="trade" />)
        expect(screen.queryByTitle('Edit setup in the chat')).toBeNull()
        expect(screen.getByTitle(/close it at the broker first/i).disabled).toBe(true)
    })

    it('locks a live setup’s bin too', () => {
        render(<FloorLists setups={[setup({ status: 'short' })]} onDeleteSetup={vi.fn()} initialDesk="trade" />)
        expect(screen.getByTitle(/close it at the broker first/i).disabled).toBe(true)
    })

    it('offers the setup pencil while it is still pre-entry', () => {
        const onEditSetup = vi.fn()
        render(<FloorLists setups={[setup()]} onEditSetup={onEditSetup} initialDesk="trade" />)
        fireEvent.click(screen.getByTitle('Edit setup in the chat'))
        expect(onEditSetup.mock.calls[0][0].id).toBe('s1')
    })

    it('renders no actions at all when no handlers are given', () => {
        render(<FloorLists setups={[setup2()]} initialDesk="trade" />)
        expect(document.querySelector('.floor-rowhost__actions')).toBeNull()
    })

    // The overlay's reveal lives in CSS, so jsdom can't exercise it — but the rule regressed once
    // already: :focus-within kept the buttons pinned to a row after a MOUSE click opened its thesis,
    // and only unmounting the desk released them. Guard the selector itself.
    it('reveals the overlay on keyboard focus, never on a lingering mouse focus', () => {
        // Read from disk: vitest stubs stylesheet imports, so `?raw` would hand back an empty string.
        const css = readFileSync(resolve(process.cwd(), 'src/cmps/Floor/Floor.scss'), 'utf8')
        const reveal = css.slice(css.indexOf('.floor-rowhost'))
        expect(reveal).toMatch(/:has\(:focus-visible\)\s+&__actions/)
        expect(reveal).not.toMatch(/&:focus-within\s+&__actions/)
    })

    // One live leg locks the WHOLE book: deleting it deletes every leg plus the chat.
    it('locks a portfolio’s bin when any holding is live, but not the healthy holdings’ own bins', () => {
        const ideas = [
            { id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'long' },
            { id: 'i2', portfolioId: 'p1', portfolioName: 'Core', asset: 'TLT', direction: 'long', status: 'waiting' },
        ]
        render(<FloorLists ideas={ideas} onDeletePortfolio={vi.fn()} onDeleteIdea={vi.fn()} />)
        fireEvent.click(deskBtn('Your portfolios'))
        expect(screen.getByTitle(/close it first to delete this portfolio/i).disabled).toBe(true)

        fireEvent.click(screen.getByText('Core').closest('button'))
        const bins = screen.getAllByTitle('Delete holding')
        expect(bins).toHaveLength(1)              // the live leg's bin is locked, not titled 'Delete holding'
        expect(bins[0].disabled).toBe(false)
    })

    // A built book sits at 'waiting' doing nothing, and this list used to offer no way to say go —
    // pencil and bin were the whole vocabulary, so the only route to activation was the other list.
    describe('activating a book', () => {
        const waiting = [
            { id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'waiting' },
            { id: 'i2', portfolioId: 'p1', portfolioName: 'Core', asset: 'TLT', direction: 'long', status: 'waiting' },
        ]

        function openBook(props) {
            render(<FloorLists ideas={waiting} {...props} />)
            fireEvent.click(deskBtn('Your portfolios'))
        }

        it('says on the row that the book is waiting, so it cannot sit un-activated unnoticed', () => {
            openBook({ onActivatePortfolio: vi.fn() })
            expect(screen.getByText('waiting')).toBeTruthy()
        })

        it('a book with every leg still waiting offers activation', () => {
            openBook({ onActivatePortfolio: vi.fn() })
            expect(screen.getByTitle(/Activate this portfolio/i)).toBeTruthy()
        })

        // Half-working is managed leg by leg — re-firing it as a book would re-enter the parts
        // already working.
        it('a book already part-working does not', () => {
            const mixed = [waiting[0], { ...waiting[1], status: 'long' }]
            render(<FloorLists ideas={mixed} onActivatePortfolio={vi.fn()} />)
            fireEvent.click(deskBtn('Your portfolios'))
            expect(screen.queryByTitle(/Activate this portfolio/i)).toBeNull()
            expect(screen.queryByText('waiting')).toBeNull()
        })

        // The gate, not the act: activating fires every leg at market at once, so the press opens
        // the same pre-activation dialog the ideas table puts in front of it.
        it('pressing it asks before firing anything', () => {
            const onActivate = vi.fn()
            openBook({ onActivatePortfolio: onActivate })
            fireEvent.click(screen.getByTitle(/Activate this portfolio/i))

            expect(onActivate).not.toHaveBeenCalled()
            expect(screen.getByText(/last gate before real exposure/i)).toBeTruthy()

            fireEvent.click(screen.getByText('Activate now'))
            expect(onActivate).toHaveBeenCalledWith('p1')
        })

        it('"Review first" opens the book in review instead of firing it', () => {
            const onActivate = vi.fn(), onEdit = vi.fn()
            openBook({ onActivatePortfolio: onActivate, onEditPortfolio: onEdit })
            fireEvent.click(screen.getByTitle(/Activate this portfolio/i))
            fireEvent.click(screen.getByText('Review first'))

            expect(onActivate).not.toHaveBeenCalled()
            expect(onEdit).toHaveBeenCalledWith('p1', { reviewMode: true })
        })

        // A surface that cannot activate must not grow a button that does nothing.
        it('no handler, no button', () => {
            openBook({})
            expect(screen.queryByTitle(/Activate this portfolio/i)).toBeNull()
        })
    })

    // A holding is edited by reopening the BOOK — its weight only means something against the
    // other legs — and the per-holding chat that would have edited one alone is the archived Idea
    // agent. So the pencil lives on the book row and nowhere below it.
    it('gives the portfolio row a pencil and the holdings none', () => {
        const ideas = [{ id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'waiting' }]
        render(<FloorLists ideas={ideas} onEditPortfolio={vi.fn()} onDeleteIdea={vi.fn()} />)
        fireEvent.click(deskBtn('Your portfolios'))
        fireEvent.click(screen.getByText('Core').closest('button'))

        expect(screen.getAllByTitle('Edit portfolio in chat')).toHaveLength(1)
        expect(screen.getByTitle('Delete holding')).toBeTruthy()
        expect(screen.queryByTitle(/Edit holding/)).toBeNull()
    })

    // Reopening a book in positions is a REVIEW, not a re-plan — re-planning sends every holding
    // back to 'waiting' and would take an open position off monitoring. handleEditPortfolio makes
    // that call from the book's state, so this pencil passes no mode; what it must not do is promise
    // an edit. It said "Edit portfolio in chat" on a live book for as long as the Floor has existed.
    it('says a live book opens a REVIEW, since that is what pressing it does', () => {
        const ideas = [
            { id: 'i1', portfolioId: 'p1', portfolioName: 'Core', asset: 'SPY', direction: 'long', status: 'long' },
            { id: 'i2', portfolioId: 'p1', portfolioName: 'Core', asset: 'QQQ', direction: 'long', status: 'waiting' },
        ]
        const onEditPortfolio = vi.fn()
        render(<FloorLists ideas={ideas} onEditPortfolio={onEditPortfolio} onDeleteIdea={vi.fn()} />)
        fireEvent.click(deskBtn('Your portfolios'))
        fireEvent.click(screen.getByText('Core').closest('button'))

        expect(screen.queryByTitle('Edit portfolio in chat')).toBeNull()
        fireEvent.click(screen.getByTitle('In position — opens a review in chat'))
        // No mode argument: the book decides, and a second copy of that judgment here could disagree.
        expect(onEditPortfolio).toHaveBeenCalledWith('p1')
    })

})

describe('every ticker in the column opens its chart', () => {
    // THE POINT IS THAT NO LIST IS MISSED. "In all lists, clicking the ticker gives the
    // chart" is a promise about the whole column, and the way it breaks is one list being
    // forgotten — which is exactly how it was before, where the old events list had a chart in
    // the workspace tab and none here.
    //
    // Read off the source rather than rendered: mounting all six desks with enough fixture
    // data to reach every row is a far larger test that would still only prove the ones it
    // happened to populate.

    const SRC = readFileSync(resolve(__dirname, 'FloorLists.jsx'), 'utf8')

    /** The source between a marker and the next closing character after it. */
    const between = (open, close) => {
        const i = SRC.indexOf(open)
        return i < 0 ? '' : SRC.slice(i, SRC.indexOf(close, i) + 1)
    }

    it('no raw ticker span is left behind', () => {
        // A plain <span className="floor-row__sym">{x.ticker}</span> is the shape that was
        // there before. The `--wide` cell is not a ticker — it carries a portfolio
        // name — and must stay exactly as it is.
        expect(SRC).not.toContain('<span className="floor-row__sym">')
    })

    it('every symbol cell is the shared one, carrying the handler', () => {
        const cells = SRC.match(/<SymbolCell[^>]*?\/>/gs) ?? []
        expect(cells.length).toBeGreaterThanOrEqual(2)
        for (const cell of cells) {
            expect(cell).toContain('onSymbolClick={onSymbolClick}')
            expect(cell).toContain('className="floor-row__sym"')
        }
    })

    it('the handler reaches every list that renders one', () => {
        // A cell wired to a prop its component never received renders a dead ticker, and
        // nothing at runtime says so.
        for (const list of ['TradeRows', 'PortfolioRows']) {
            // Plain string slicing rather than a built regex: expressing `function Foo({`
            // as a pattern needs escaping that is its own source of bugs, and "the text
            // between here and the next bracket" needs none of it.
            expect(between(`function ${list}(`, ')'), `${list} signature`)
                .toContain('onSymbolClick')
            // No line ending in the marker: this file is CRLF on Windows and LF in CI, and
            // a `\n` in the search string silently matches neither there.
            expect(between(`<${list}`, '>'), `${list} usage`)
                .toContain('onSymbolClick={onSymbolClick}')
        }
    })

    it('the queued desk is deliberately left out', () => {
        // It renders an action SENTENCE, not a ticker cell — there is nothing to click.
        expect(between('function QueuedRow(', ')')).not.toContain('onSymbolClick')
    })
})

// Every list can be sorted from one bar at the top of the open desk. The options are the desk's
// own (floor.sort.js, tested there); what is pinned here is the bar itself — when it shows, that it
// reorders the rows on screen, and that the choice survives a reload.
describe('FloorLists — sorting', () => {
    afterEach(() => { try { localStorage.clear() } catch { /* no storage */ } })

    // The trade desk's setups (the Watchlists these ran on were archived 2026-11-09).
    const rows = [
        setup({ id: 'c1', asset: 'MSFT', savedAt: 1 }),
        setup({ id: 'c2', asset: 'AAPL', savedAt: 3 }),
        setup({ id: 'c3', asset: 'NVDA', savedAt: 2 }),
    ]
    const rowSyms = () => [...document.querySelectorAll('.floor-panel .floor-row')]
        .map(r => r.querySelector('.floor-row__sym')?.textContent)
    const sortSelect = () => screen.getByRole('combobox')
    const dirBtn     = () => screen.getByRole('button', { name: /ascending|descending/i })

    it('shows no sort bar over a single row', () => {
        render(<FloorLists setups={[rows[0]]} initialDesk="trade" />)
        expect(screen.queryByRole('combobox')).toBeNull()
    })

    // Roy, 2026-10-31: "the sorting btns put them in the header and remove the div they are in now".
    it('sits in the list window\'s header bar, with no strip of its own over the rows', () => {
        render(<FloorLists setups={rows} initialDesk="trade" />)
        expect(sortSelect().closest('.detail-panel__bar')).toBeTruthy()
        expect(document.querySelector('.floor-sort')).toBeNull()
    })

    it('opens on the default order, with the arrow disabled', () => {
        render(<FloorLists setups={rows} initialDesk="trade" />)
        expect(sortSelect().value).toBe('default')
        expect(dirBtn().disabled).toBe(true)
        expect(rowSyms()).toEqual(['MSFT', 'AAPL', 'NVDA'])
    })

    it('reorders the rows by the picked field, and the arrow flips it', () => {
        render(<FloorLists setups={rows} initialDesk="trade" />)
        fireEvent.change(sortSelect(), { target: { value: 'symbol' } })
        expect(rowSyms()).toEqual(['AAPL', 'MSFT', 'NVDA'])
        fireEvent.click(dirBtn())
        expect(rowSyms()).toEqual(['NVDA', 'MSFT', 'AAPL'])
        // Created starts newest-first, whatever the previous option's direction was.
        fireEvent.change(sortSelect(), { target: { value: 'newest' } })
        expect(rowSyms()).toEqual(['AAPL', 'NVDA', 'MSFT'])
    })

    it('back to Default restores the server order', () => {
        render(<FloorLists setups={rows} initialDesk="trade" />)
        fireEvent.change(sortSelect(), { target: { value: 'symbol' } })
        fireEvent.change(sortSelect(), { target: { value: 'default' } })
        expect(rowSyms()).toEqual(['MSFT', 'AAPL', 'NVDA'])
    })

    it('remembers the choice per desk across a remount', () => {
        const { unmount } = render(<FloorLists setups={rows} initialDesk="trade" />)
        fireEvent.change(sortSelect(), { target: { value: 'symbol' } })
        unmount()
        render(<FloorLists setups={rows} initialDesk="trade" />)
        expect(sortSelect().value).toBe('symbol')
        expect(rowSyms()).toEqual(['AAPL', 'MSFT', 'NVDA'])
    })

    // Books are built inside the desk from their ideas, so the sort has to happen there too.
    it('sorts portfolio books', () => {
        const ideas = [
            { id: 'i1', portfolioId: 'p1', portfolioName: 'Zeta',  asset: 'SPY', status: 'waiting', savedAt: 2 },
            { id: 'i2', portfolioId: 'p2', portfolioName: 'Alpha', asset: 'TLT', status: 'waiting', savedAt: 1 },
        ]
        render(<FloorLists ideas={ideas} initialDesk="portfolio" />)
        expect(rowSyms()).toEqual(['Zeta', 'Alpha'])
        fireEvent.change(sortSelect(), { target: { value: 'name' } })
        expect(rowSyms()).toEqual(['Alpha', 'Zeta'])
    })
})
