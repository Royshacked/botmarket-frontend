// The Hotlist's words and numbers (docs/design/daily-names.md §5, §8). Pure — the panel renders what
// these return, and the tests read them without a DOM.

/** The board's columns, in the trader's words (the backend's hotlist.argus COLUMN_WORDS, shortened for a header). */
export const COLUMN_LABEL = Object.freeze({
    open: 'Open', mid: 'Mid-day', eod: 'Into close', tomorrow: 'Tomorrow', week: 'This week',
})
export const COLUMN_TITLE = Object.freeze({
    open:     'The session open — the first 30–60 minutes',
    mid:      'Mid-session',
    eod:      'Into the close',
    tomorrow: 'Tomorrow — held overnight into the next session',
    week:     'This week — 2 to 10 days (short-term swing)',
})
export const CHECKPOINT_LABEL = Object.freeze({
    premarket: '08:00 pre-market', preopen: '09:20 pre-open', mid: '10:30', eod: '14:30', close: '15:30',
    // The week board, built after the close (2026-10-25: the day checkpoints above were archived — past days keep them).
    overnight: 'overnight',
})

const GRADE_RANK = { A: 3, B: 2, C: 1 }

/** A cell's free range as one short line: "2.1% · 0.45× ATR", "open sky", or null. */
export function fmtRange(range) {
    if (!range) return null
    if (range.open_sky) return 'open sky'
    const pct = Number.isFinite(range.pct) ? `${range.pct.toFixed(1)}%` : null
    const atr = Number.isFinite(range.atr_mult) ? `${range.atr_mult.toFixed(2)}× ATR` : null
    return [pct, atr].filter(Boolean).join(' · ') || null
}

/** The level a range is measured to, for the cell's title. */
export function rangeTitle(range) {
    if (!range) return null
    if (range.open_sky) return 'No level overhead — price is above every high this column counts'
    return Number.isFinite(range.level) ? `Room to ${range.level} — the nearest level overhead` : null
}

/**
 * The column a row is BEST graded on — the one "Build with Mentor" hands over. Argus's pick column
 * wins when there is one; else the highest grade, then the most room. Null when nothing is graded.
 */
export function bestColumn(row, columns) {
    if (row?.pick?.column && row.cells?.[row.pick.column]?.grade) return row.pick.column
    const graded = (columns ?? []).filter(c => row?.cells?.[c]?.grade)
    if (!graded.length) return null
    const room = c => (row.cells[c].range?.open_sky ? 99 : (row.cells[c].range?.atr_mult ?? -1))
    return graded.sort((a, b) => (GRADE_RANK[row.cells[b].grade] - GRADE_RANK[row.cells[a].grade]) || room(b) - room(a))[0]
}

// ─── A list per horizon (docs/design/horizon-chains.md §1; Roy, 2026-10-23) ───

/** Argus's pick for one column on a row — per column since 2026-10-23, the single `pick` before. Pure. */
export function pickFor(row, column) {
    if (row?.picks) return row.picks[column] ?? null
    return row?.pick?.column === column ? row.pick : null
}

/** How many of the day's names are graded on each column. Pure. */
export function horizonCounts(rows) {
    return Object.fromEntries(COLUMN_ORDER.map(c => [c, (rows ?? []).filter(r => r?.cells?.[c]?.grade).length]))
}

/**
 * One horizon's list: the names graded on `column` — Argus's picks for it first (his order), then the grade, then the
 * most room, then the symbol. Pure.
 */
export function horizonRows(rows, column) {
    const room = r => (r.cells[column].range?.open_sky ? 99 : (r.cells[column].range?.atr_mult ?? -1))
    const rank = r => pickFor(r, column)?.rank ?? 99
    return (rows ?? []).filter(r => r?.cells?.[column]?.grade)
        .sort((a, b) => rank(a) - rank(b) || (GRADE_RANK[b.cells[column].grade] - GRADE_RANK[a.cells[column].grade]) || room(b) - room(a)
            || String(a.symbol).localeCompare(String(b.symbol)))
}

/**
 * Prometheus's catalyst read per symbol (catalystRead.service): the live one, else the latest. Pure. `[]`/null → an
 * empty map. `day` — the list's session date: a SETTLED read (hit, expired, pass) shows only when it was made on that
 * day's board, or a read that expired ten days ago would sit on a name back for another reason, looking current
 * (code review 2026-10-24). An active read always shows.
 */
export function readsBySymbol(reads, day = null) {
    const by = new Map()
    for (const r of reads ?? []) {
        if (day && r.status !== 'active' && r.context?.day !== day) continue
        const cur = by.get(r.symbol)
        if (!cur || (r.status === 'active' && cur.status !== 'active') || (cur.status !== 'active' && String(r.set_at) > String(cur.set_at))) by.set(r.symbol, r)
    }
    return by
}

/** A target's band is shown only with BOTH ends — a run-up line can carry one quartile without the other. Pure. */
export const hasBand = (t) => Number.isFinite(t?.low) && Number.isFinite(t?.high)

/** Why a read has no target, in words (catalystRead.service `pass_reason`). */
export const PASS_WHY = Object.freeze({
    report_too_close: 'read after the last session before its report',
    nothing_open: 'nothing left open',
    too_small: 'too little left open to trade',
    already_ran: 'it already ran its usual run-up this cycle',
    unsized: 'not sized',
    no_target: 'he set no target he would trade toward',
    company: 'the company cannot carry it',
    contradicted: 'the record cuts against it',
    unclear: 'too thin to tell',
    not_worth: 'its reports are not good enough to go into the run-up',
    no_report: 'no report date ahead — not a run-up',
})

/** Prometheus's word on the company under the trade (catalystRead `company.verdict`). */
export const COMPANY_LABEL = Object.freeze({ sound: 'sound', weak: 'weak', broken: 'cannot carry it' })

/**
 * A read that CONFIRMS the name for the week — Prometheus set a target on it (live, or since hit / expired), or, on a
 * run-up rule name, said it is worth the run-up: the target is optional there (backend docs/design/runup-reads.md §2;
 * Roy, 2026-10-31). Pure.
 */
export const isConfirmedRead = (read) => Boolean(read) && read.status !== 'pass' && (Boolean(read.target) || read.run_up?.worth === true)

/** A confirmed read's call on the report: true when Prometheus says hold through it (runup-reads.md §2 (b)). Pure. */
export const holdsThrough = (read) => isConfirmedRead(read) && read.through_report?.call === 'hold'

/**
 * Why a narrowed list (This week's confirmed names, a horizon's Argus names) is empty, in words. Pure. `argus` — the
 * horizon's Argus names; `reads` — the list's reads by symbol. On the confirmed list it says where his reads stand:
 * still loading (`readsLoading` — not "still to read": they may all be in), still to come, all passes, or not loaded.
 */
export function emptyNamesText({ shown, column, argus = [], screened = 0, reads = new Map(), readsFailed = false, readsLoading = false, rule = false }) {
    const label = (COLUMN_LABEL[column] ?? column ?? '').toLowerCase()
    // The run-up rule's week (2026-10-25): no Argus — `argus` is the rule's names, and Prometheus reads them overnight.
    if (rule && shown === 'confirmed') {
        // No Run-up names view to point at (Roy, 2026-10-31): the text says where his reads stand, and no more.
        if (readsFailed) return 'The analyst’s reads could not be loaded.'
        if (readsLoading) return 'Loading the analyst’s reads…'
        const unread = argus.filter(r => !reads.get(r.symbol)).length
        if (unread) return `The analyst has ${unread} of the ${argus.length} run-up names still to read — they are read after the list is built.`
        return `The analyst confirmed none of the ${argus.length} run-up names this week.`
    }
    if (shown !== 'confirmed') return `The stock picker confirmed no names for ${label} on this list${screened ? ` — the screener let ${screened} through: see All screened` : ''}.`
    if (readsFailed) return 'The analyst’s reads could not be loaded — see Picks.'
    if (readsLoading) return 'Loading the analyst’s reads…'
    if (!argus.length) return `The stock picker chose no names for ${label} on this list${screened ? ` — the screener let ${screened} through: see All screened` : ''}.`
    const unread = argus.filter(r => !reads.get(r.symbol)).length
    if (unread) return `The analyst has ${unread} of the ${argus.length} picks still to read — they are read after the 09:20 board. See Picks meanwhile.`
    return `The analyst confirmed none of the ${argus.length} picks — open them under Picks to see why.`
}

/** When a read was made, in New York time — "Oct 23, 15:51 ET". Pure; '' without one. */
export function readTime(iso) {
    const ms = Date.parse(iso ?? '')
    if (!Number.isFinite(ms)) return ''
    return `${new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'America/New_York' })} ET`
}

/** A read's target as the list's short cell: "277.34 · +0.2% from 276.70", "hit", "pass", or null. Pure. */
export function readCell(read) {
    if (!read) return null
    if (read.status === 'pass') return { text: 'pass', title: `Analyst: ${read.verdict} — no target${PASS_WHY[read.pass_reason] ? ` (${PASS_WHY[read.pass_reason]})` : ''}` }
    const t = read.target
    // Confirmed for the run-up with no target of his (runup-reads.md §2): the rule's trade, out before the report.
    if (!t) {
        if (!isConfirmedRead(read)) return null
        const state = read.status === 'closed' ? 'closed' : null
        return { text: state ? 'run-up · closed' : 'run-up', state,
            title: `Analyst: worth the run-up — no target set; out before the ${read.exit_before ?? ''} report${read.run_up?.why ? `. ${read.run_up.why}` : ''}` }
    }
    // Measured from the READ'S OWN PRICE, not the row's Last: Last is the price at the checkpoint that listed the name,
    // often hours before the read — RCL's 08:00 quote of 283.45 sat over a 15:51 target of 277.34 set from 276.70,
    // and read as a hit that never happened (Roy, 2026-10-24).
    const from = Number.isFinite(t.spot) ? t.spot : Number.isFinite(read.price_at_read) ? read.price_at_read : null
    const open = Number.isFinite(t.open_pct) ? `${t.open_pct > 0 ? '+' : ''}${t.open_pct.toFixed(1)}%${from != null ? ` from ${from.toFixed(2)}` : ''}` : null
    const state = read.status === 'hit' ? 'hit' : read.status === 'expired' ? 'expired' : null
    return {
        text: [t.value.toFixed(2), state ?? open].filter(Boolean).join(' · '),
        title: `The analyst's ${t.basis === 'prometheus' ? 'swing' : 'catalyst'} target ${t.value.toFixed(2)}${hasBand(t) ? ` (band ${t.low.toFixed(2)}–${t.high.toFixed(2)})` : ''}`
            + `${from != null ? `, set from ${from.toFixed(2)} at the read (${readTime(read.set_at)})` : ''}, valid until ${String(read.valid_until).slice(0, 10)} — ${read.verdict}`
            // His own number (2026-10-24) says how far it sits from the tools' yardstick; the company rides along.
            + `${Number.isFinite(t.yardstick?.open_pct) ? `; yardstick ${t.yardstick.open_pct > 0 ? '+' : ''}${t.yardstick.open_pct.toFixed(1)}%` : ''}`
            + `${read.company?.verdict ? `; company ${COMPANY_LABEL[read.company.verdict] ?? read.company.verdict}` : ''}`
            // Far past the options' implied move and the yardstick (2026-10-24): shown, not blocked — his call.
            + `${t.stretch ? `; a stretch — ${t.stretch.times}× the implied move / yardstick` : ''}`,
        state,
    }
}

// ─── Did it work? (Roy, 2026-10-24) ──────────────────────────────────────────────

const _sp = (v) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—')
const _moves = (r) => `best ${_sp(r.mfe_pct)}, worst ${_sp(r.mae_pct)}, ended ${_sp(r.ret_pct)}`

/**
 * A cell's RESULT (botmarket-backend hotlist.service cellResult) as the list's short mark: `{ text, title, tone }` —
 * tone `good` / `bad` / `dim` — or null without one. Pure. Reached / missed the free-range level the grade measured
 * room to; an open-sky cell (no level) is up or down by the window's end; before that, open or scoring.
 */
export function resultCell(res) {
    if (!res) return null
    const partial = res.partial ? ' (partial window — some bars missing)' : ''
    const level = Number.isFinite(res.level) ? res.level.toFixed(2) : 'its level'
    switch (res.state) {
    case 'reached': return { text: '✓ reached', tone: 'good', title: `Reached ${level} — ${_moves(res)}${partial}` }
    case 'missed':  return { text: `✗ best ${_sp(res.mfe_pct)}`, tone: 'bad', title: `Did not reach ${level} — ${_moves(res)}${partial}` }
    case 'up':      return { text: `↑ ${_sp(res.ret_pct)}`, tone: 'good', title: `No level to reach (open sky, or the run-up rule's): ended up — ${_moves(res)}${partial}` }
    case 'down':    return { text: `↓ ${_sp(res.ret_pct)}`, tone: 'bad', title: `No level to reach (open sky, or the run-up rule's): ended down — ${_moves(res)}${partial}` }
    case 'open':    return { text: 'open', tone: 'dim', title: `The window runs until ${res.ends} — its result comes after it closes` }
    case 'scoring': return { text: 'scoring', tone: 'dim', title: 'The window has closed — scored after 18:00 ET' }
    case 'no_data': return { text: '—', tone: 'dim', title: 'No prices came for its window' }
    default:        return null
    }
}

/**
 * A column's BACKTEST (backend hotlistBacktest — the week replay over past sessions, kept apart from the live record) as
 * the strip's parts: the span, the screener's names' and the pool's "up 61% · avg +0.4% (2,400)", and the caveats. Pure. Null
 * without one.
 */
/** The ways in a replay splits by (backend hotlist.columns `path`; the open's from hotlistBacktest.day), as the record names them. */
export const PATH_LABEL = Object.freeze({ catalyst: 'catalyst (earnings beat)', scheduled: 'run-up', gap: 'the gap' })

export function backtestLine(summary, column) {
    const b = summary?.backtest?.[column]
    if (!b?.summary) return null
    const part = (x) => (x?.n ? `up ${Math.round(x.up_rate)}% · avg ${_sp(x.ret_mean)} (${x.n.toLocaleString('en-US')})` : 'none')
    return {
        span: `${b.sessions} sessions, ${b.from} → ${b.to}`,
        // No grades on the Hotlist (Roy, 2026-10-24: hidden on This week too) — the screener's names, by the path that let
        // them in (2026-10-24: "what is the accumulation path?"), against its pool. A replay stored before the paths has none.
        parts: [
            ['the screener’s names', part(b.summary.graded)],
            ...Object.entries(PATH_LABEL).filter(([p]) => b.summary.paths?.[p]).map(([p, label]) => [label, part(b.summary.paths[p])]),
            ['the pool', part(b.summary.pool)],
        ],
        caveats: b.caveats ?? [],
    }
}

/**
 * ARGUS'S RECORD (backend hotlist.outcomes argusRecord) for a column — or `all` — as the strip's phrases: his picks, his
 * avoids and the names he left unmarked, each "up 73% · avg +0.6% (11)". Pure. Null without a scored name.
 */
export function argusRecordLine(summary, column = 'all') {
    const g = summary?.argus?.[column]
    if (!g || !(g.pick?.n || g.avoid?.n || g.unmarked?.n || g.spot?.n || g.passed?.n)) return null
    const part = (x) => (x?.n ? `up ${Math.round(x.up_rate)}% · avg ${_sp(x.ret_mean)} (${x.n})` : 'none yet')
    // The pool he read (2026-10-24): his spots against the pool names he passed on — once he has read a pool.
    const pool = g.spot?.n || g.passed?.n ? [['spotted in the pool', part(g.spot)], ['pool passed on', part(g.passed)]] : []
    return [['picks', part(g.pick)], ['avoids', part(g.avoid)], ['unmarked', part(g.unmarked)], ...pool]
}

/**
 * A column's record for the strip over its list. Pure. No horizon shows grades (2026-10-24: the day trades, then This
 * week): the record is the board against the rest, and Argus's beside it. The grades are still the screener's, and still
 * scored, out of sight.
 */
export function columnRecord(summary, column) {
    const c = summary?.[column]
    if (!c) return null
    return {
        // The board's cut against the rest (2026-10-24): the names it showed vs the graded names past it — once the wide
        // set has any. "up 58% · avg +0.4% (60)".
        cut: c.off?.n || c.pool?.n ? { board: _groupText(c.board), off: _groupText(c.off), pool: _groupText(c.pool) } : null,
        // THE RUN-UP RULE's own record (backend summarize `week.rule`, 2026-10-25) — apart from the week's older,
        // Argus-era outcomes. "up 60% · avg +0.8% (40) over 9 sessions".
        rule: c.rule?.n ? `${_groupText(c.rule)} over ${c.rule.sessions} session${c.rule.sessions === 1 ? '' : 's'}` : null,
    }
}

const _groupText = (x) => (x?.n ? `up ${Math.round(x.up_rate)}% · avg ${_sp(x.ret_mean)} (${x.n})` : 'none yet')

// ─── The house's book: Swing and Long term (Roy, 2026-10-24) ─────────────────────

/** The two longer lists — the house's coverage by its target's horizon (backend houseBook.service BOOKS). */
export const BOOK_ORDER = Object.freeze(['swing', 'long_term'])
export const BOOK_LABEL = Object.freeze({ swing: 'Swing', long_term: 'Long term' })
export const BOOK_TITLE = Object.freeze({
    swing:     "Swing — covered names with a 3–6 month price target",
    long_term: "Long term — covered names with a 12–24 month price target",
})
/** COVERED COMPANIES (Roy, 2026-10-28: "4 tabs — week / swing / long term / covered companies"): the whole book, both
 *  horizons, and Prometheus's scorecard — the Hotlist's fourth tab. */
export const COVERED = 'covered'
export const COVERED_LABEL = 'Covered companies'
/** Every live row of the book, both horizons, each tagged with the book it sits in (`book`). Pure. */
export function coveredRows(book) {
    return BOOK_ORDER.flatMap(b => (book?.[b] ?? []).map(r => ({ ...r, book: b })))
}
const BUY = new Set(['strong_buy', 'buy'])
/** A long the house would buy (a rating of buy or strong buy). */
export const isBuy = (row) => BUY.has(row?.rating)

/**
 * A book row's RESULT as the list's short mark `{ text, title, tone }`. Pure. Settled: ✓ hit, ✗ broken, expired; live:
 * the move since the target was set, its tone by how it stands against SPY over the same days.
 */
export function bookResult(row) {
    if (!row) return null
    const since = _sp(row.since_set_pct), vs = _sp(row.vs_spy)
    const moved = row.since_set_pct != null ? ` — ${since} since the target was set${row.vs_spy != null ? `, ${vs} vs SPY` : ''}` : ''
    switch (row.state) {
    case 'hit':     return { text: '✓ hit', tone: 'good', title: `The target was reached${moved}` }
    case 'broken':  return { text: '✗ broken', tone: 'bad', title: `The analyst marked the thesis broken${moved}` }
    case 'expired': return { text: 'expired', tone: 'bad', title: `The target date passed without a hit${moved}` }
    default:
        if (row.since_set_pct == null) return { text: '—', tone: 'dim', title: 'No price on the day the target was set yet — it is read in the background' }
        // Within a tenth of a point of SPY (a target set today has moved nothing yet) is neither ahead nor behind.
        return { text: `${since}${row.vs_spy != null ? ` (${vs})` : ''}`, tone: row.vs_spy == null || Math.abs(row.vs_spy) < 0.1 ? 'dim' : row.vs_spy > 0 ? 'good' : 'bad',
            title: `Since the target was set (${String(row.set_at).slice(0, 10)}): ${since}${row.vs_spy != null ? `; SPY ${_sp(row.spy_since_pct)} — ${vs} against it` : ''}` }
    }
}

/** How far toward the target, as a short cell — "62%" — or null. Pure. */
export function bookProgress(row) {
    return Number.isFinite(row?.progress) ? `${Math.round(row.progress * 100)}%` : null
}

/** The timing verdicts and their words (backend bookTiming ALL_VERDICTS; forecast-view.md §6 2). */
const TIMING_WORDS = Object.freeze({
    now: { text: 'Now', cls: 'now', said: 'a buy now' },
    wait: { text: 'Wait', cls: 'wait', said: 'wait for a lower price' },
    wait_odds: { text: 'Wait', cls: 'wait', said: 'wait for the network to call it' },
    against: { text: 'Against', cls: 'wait', said: 'the network calls it to lose' },
})

/**
 * THE TRADER'S TIMING READ on a book row (backend bookTiming.service — Argus's until 2026-11-28; Roy, 2026-11-02: "Ask
 * Argus" made part of the weekly run, the same for every user): the network's odds on the company and its industry
 * decide whether it may be a buy (`wait_odds`, `against` — by code), then the trader reads the chart for now or a price
 * (`now`, `wait`). → `{ text, cls, title, line }` or null without one. `text` the cell, `title` everything said, `line`
 * the row page's sentence. Pure.
 */
export function bookTiming(row) {
    const t = row?.timing
    const words = TIMING_WORDS[t?.verdict]
    if (!words) return null
    const waits = t.verdict === 'wait' || t.verdict === 'wait_odds'
    const week = t.week ? `week of ${t.week}` : null
    const said = [waits && t.wait_for ? `Wait for ${t.wait_for}.` : null, t.why, t.wrong_if ? `Wrong if: ${t.wrong_if}` : null].filter(Boolean)
    const head = waits ? `Wait — for ${t.wait_for ?? 'the network to call it'}.` : t.verdict === 'against' ? 'Against.' : 'Now.'
    return {
        text: words.text, cls: `hot-timing hot-timing--${words.cls}`,
        title: [`The trader's timing read${week ? ` (${week})` : ''}: ${words.said}`, ...said].join(' — '),
        line: [head, t.why, t.wrong_if ? `Wrong if: ${t.wrong_if}` : null].filter(Boolean).join(' '),
        week,
    }
}

/** The weekly chain's sources: Pythia's (asleep since 2026-11-28) and the situation network's (backend houseBook CHAIN_SOURCES). */
export const isChain = (origin) => origin?.source === 'pythia' || origin?.source === 'network'

/** The window words a network call speaks for. */
const NETWORK_WINDOW = Object.freeze({ swing: 'near term (0–6 months)', long_term: 'long term (6–24 months)' })

/** Where a name came from, in a few words: the weekly chain's industry or theme, or the desk. Pure. */
export function bookOrigin(row) {
    const o = row?.origin
    if (!isChain(o)) return { text: 'desk', title: 'Researched at the desk (not from the weekly chain)' }
    // The situation network (forecast-view.md §3): its call on the company, its industry or a theme sent it.
    if (o.source === 'network') {
        const on = o.kind === 'company' ? `${row.symbol} itself` : `the ${o.kind ?? 'industry'} ${o.subject ?? ''}`
        const p = typeof o.p === 'number' ? ` (${Math.round(o.p * 100)}%)` : ''
        if (o.still === false) {
            return { text: `${o.subject ?? 'Network call'} · no longer called`,
                title: `Sent by the situation network's call on ${on} to win${p}, ${NETWORK_WINDOW[o.verdict] ?? ''}; it no longer makes that call — off the ${o.verdict === 'long_term' ? 'Long term' : 'Swing'} list, the coverage still live` }
        }
        return { text: o.subject ?? 'Network call', title: `The situation network calls ${on} to win${p}, ${NETWORK_WINDOW[o.verdict] ?? ''}${o.as_of ? ` (run of ${o.as_of})` : ''} → the analyst` }
    }
    // Pythia no longer calls what sent it (2026-10-28): off Swing / Long term, here in Covered companies.
    if (o.still === false) {
        return { text: `${o.subject ?? 'Industry call'} · no longer called`,
            title: `Sent by the industry strategist's ${o.verdict === 'long_term' ? 'long-term' : o.verdict ?? ''} call on ${o.subject ?? 'its industry'}; it is now rated ${VERDICT_WORDS[o.verdict_now] ?? o.verdict_now ?? '—'} — off the ${o.verdict === 'long_term' ? 'Long term' : 'Swing'} list, the coverage still live` }
    }
    return { text: o.subject ?? 'Industry call', title:`The weekly chain: the industry strategist's ${o.verdict === 'long_term' ? 'long-term' : o.verdict ?? ''} call on the ${o.kind ?? 'industry'} ${o.subject ?? ''} → the stock picker's pick → the analyst` }
}

// ─── The weekly chain's survivors (Roy, 2026-10-24: "Pythia brings the industry → Argus brings names from it →
// Prometheus analyses them and brings a thesis and PT — the survivors in the Hotlist") ─────────────────────────────

/**
 * The book's names that SURVIVED the chain, in the book's order. Pure. Pythia picks the industries, Argus the names
 * in them, and Prometheus covers the names Argus picked: the COVERED names are the list (Roy, 2026-10-24), whatever the
 * rating. Covered through the chain (`origin` pythia), or sent by it and already covered at the desk
 * (`already_covered`). A name Prometheus passed on has no live row, so it is not here.
 */
export function chainSurvivors(book, column) {
    // The server marks each row `list` (houseBook.listOf — the same rule, and the record is over it); a server before
    // it: the rule here.
    if (_marked(book, column)) return book[column].filter(r => r.list === 'on')
    return _chainRows(book, column).filter(r => _stillCalled(book, column, r) !== false)
}

const _marked = (book, column) => (book?.[column] ?? []).some(r => r && 'list' in r)

/**
 * The chain's names Pythia NO LONGER calls for this book (Roy, 2026-10-28: "if a name is not relevant anymore to swing
 * or long term — leave it only in covered companies"): her verdict on the industry or theme that sent it has moved
 * (backend houseBook.stillCalled). Off the list; still in the book — Covered companies. Pure.
 */
export function chainLeft(book, column) {
    if (_marked(book, column)) return book[column].filter(r => r.list === 'left')
    return _chainRows(book, column).filter(r => _stillCalled(book, column, r) === false)
}

function _chainRows(book, column) {
    const picked = new Set((book?.picks?.[column] ?? []).filter(p => ['covered', 'already_covered'].includes(p.state)).map(p => p.symbol))
    return (book?.[column] ?? []).filter(r => isChain(r?.origin) || picked.has(r?.symbol))
}

// The row's own origin when it came through the chain; a desk name Argus picked carries it on its pick. Unknown is null.
const _stillCalled = (book, column, r) => (isChain(r?.origin) ? r.origin.still
    : (book?.picks?.[column] ?? []).find(p => p.symbol === r?.symbol)?.still) ?? null

/** Pythia's verdict words, for a name that left (industryAssessment VERDICTS). */
export const VERDICT_WORDS = Object.freeze({ swing: 'for swing', long_term: 'for long term', not_long_term: 'not for long term', watch: 'watch', avoid: 'avoid', no_case: 'no case' })

/** Why Prometheus passed on a chain pick, in words (researchRun's reject reasons). */
export const PICK_PASS_WHY = Object.freeze({
    no_edge: 'he could not defend a number',
    horizon_off_book: 'his target fell outside this book’s horizon',
    no_read: 'no read came back',
})

/**
 * Where one of the chain's picks stands, as the list's cell `{ text, tone }`. Pure. `row` — its live coverage in this
 * book, or null. Covered: his rating and target; passed: why; waiting: for him.
 */
export function pickCell(pick, row = null) {
    const cell = _pickCell(pick, row)
    // A covered pick whose call Pythia has since dropped: off this list, in Covered companies only (2026-10-28).
    if (pick?.still === false && ['covered', 'already_covered'].includes(pick.state)) {
        return { text: `${cell.text} · industry call now: ${VERDICT_WORDS[pick.verdict_now] ?? pick.verdict_now ?? 'no call'} — off this list`, tone: 'dim' }
    }
    return cell
}

function _pickCell(pick, row) {
    const rated =row ? `${String(row.rating ?? 'unrated').replace('_', ' ')}${Number.isFinite(row.target) ? ` · target ${row.target.toFixed(2)}${Number.isFinite(row.upside_pct) ? ` (${_sp(row.upside_pct)})` : ''}` : ''}` : null
    switch (pick?.state) {
    case 'covered': return row ? { text: rated, tone: isBuy(row) ? 'good' : 'dim' } : { text: 'covered — no longer live', tone: 'dim' }
    case 'already_covered': return { text: row ? `covered at the desk: ${rated}` : 'covered at the desk', tone: row && isBuy(row) ? 'good' : 'dim' }
    case 'passed': return { text: `pass — ${PICK_PASS_WHY[pick.reason] ?? pick.reason ?? 'no coverage'}`, tone: 'bad' }
    default: return { text: 'waiting for the analyst', tone: 'dim' }
    }
}

/**
 * A book's track record as one line's parts. Pure. → `{ settled, live }` phrases, or null on no record.
 */
export function bookRecordLine(rec) {
    if (!rec?.n) return null
    const settledN = (rec.hit ?? 0) + (rec.broken ?? 0) + (rec.expired ?? 0)
    const settled = settledN
        ? `settled ${settledN}: ${rec.hit} hit, ${rec.broken} broken, ${rec.expired} expired — ${Math.round(rec.hit_rate)}% hit`
        : 'no target has come due yet'
    const live = rec.priced
        ? `median ${_sp(rec.median_since)} since set, ${_sp(rec.median_vs_spy)} vs SPY; ${Math.round(rec.beat_spy)}% beating SPY (${rec.priced} priced)`
        : 'no moves priced yet'
    return { settled, live }
}

// PROMETHEUS'S SCORECARD (Roy, 2026-10-27) — the marks a coverage call is graded at, and the words for a source.
export const SCORE_MARKS = Object.freeze(['1m', '3m', '6m', '12m'])
export const SCORE_SOURCE = Object.freeze({ forward: 'Since the scorecard', backfill: 'Before it (seeded)' })

/**
 * One scorecard summary `{ n, mean, median, beat, judge }` → a cell `{ text, tone, title }`, or null with nothing graded.
 * "+0.4% · 52% beat · 77" — the mean vs the yardstick, the share beating it, how many; dim while under the bar to judge.
 * `bench` names the yardstick in the title: SPY, or the call's own sector fund (2026-11-22).
 */
export function scoreCell(s, minJudge = 20, bench = 'SPY') {
    if (!s?.n) return null
    const tone = !s.judge ? 'dim' : s.mean > 0 ? 'good' : s.mean < 0 ? 'bad' : 'dim'
    return {
        text: `${_sp(s.mean)} · ${Math.round(s.beat)}% beat · ${s.n}`,
        tone,
        title: `Mean ${_sp(s.mean)} vs ${bench}, median ${_sp(s.median)}; ${Math.round(s.beat)}% of ${s.n} beat ${bench}${s.judge ? '' : ` — under ${minJudge}, too few to judge`}`,
    }
}

/**
 * BUYS MINUS SELLS (2026-11-22) — one mark's spread `{ mean, buys, sells, buy_mean, sell_mean, judge }` → a cell, or null.
 * "+5.0% · 40 / 12" — how far the buys beat the sells, and how many of each; dim without both sides or under the bar
 * (each side needs `minJudge`).
 */
export function spreadCell(s, minJudge = 20, bench = 'SPY') {
    if (!s?.n) return null
    const tone = !s.judge || !Number.isFinite(s.mean) ? 'dim' : s.mean > 0 ? 'good' : s.mean < 0 ? 'bad' : 'dim'
    return {
        text: `${_sp(s.mean)} · ${s.buys} / ${s.sells}`,
        tone,
        title: `The ${s.buys} buys averaged ${_sp(s.buy_mean)} vs ${bench}, the ${s.sells} sells ${_sp(s.sell_mean)}`
            + (Number.isFinite(s.mean) ? ` — the buys beat the sells by ${_sp(s.mean)}` : ' — no spread without both sides')
            + (s.judge ? '' : ` · under ${minJudge} a side, too few to judge`),
    }
}

/** The book's sortable columns, each with the direction it sorts in first. */
// Every column of Swing / Long term / Covered sorts (Roy, 2026-11-20) — the first click goes the useful way: prices and
// upside high first, the best rating first, Now before Wait, the nearest date first, names and origins A→Z.
export const BOOK_SORTS = Object.freeze({
    symbol: 'asc', upside: 'desc', since: 'desc', vs_spy: 'desc', progress: 'desc', days_left: 'asc',
    last: 'desc', rating: 'desc', target: 'desc', timing: 'desc', from: 'asc',
})
// A rating's rank, best highest; a word not here sorts with the missing (last).
const RATING_RANK = Object.freeze({ strong_buy: 5, buy: 4, outperform: 4, overweight: 4, hold: 3, neutral: 3, underperform: 2, underweight: 2, sell: 2, strong_sell: 1 })
const TIMING_RANK = Object.freeze({ now: 3, wait: 2, wait_odds: 1, against: 0 })
const BOOK_KEY = {
    symbol: (r) => r.symbol ?? '', upside: (r) => r.upside_pct, since: (r) => r.since_set_pct, vs_spy: (r) => r.vs_spy,
    progress: (r) => r.progress, days_left: (r) => r.days_left,
    last: (r) => r.price, target: (r) => r.target,
    rating: (r) => RATING_RANK[String(r.rating ?? '').toLowerCase()],
    timing: (r) => TIMING_RANK[r.timing?.verdict],
    from: (r) => String(bookOrigin(r).text ?? '').toLowerCase(),   // A→Z regardless of case: "desk" among "Banks", "Semis"
}

/** A book sorted by one column — missing values last either way; null key keeps the server's order. Pure. */
export function sortBook(rows, key, dir) {
    if (!key || !BOOK_KEY[key]) return [...(rows ?? [])]
    const get = BOOK_KEY[key]
    const sign = (dir ?? BOOK_SORTS[key]) === 'desc' ? -1 : 1
    const known = (v) => v != null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))
    return [...(rows ?? [])].sort((a, b) => {
        const va = get(a), vb = get(b)
        if (known(va) !== known(vb)) return known(va) ? -1 : 1
        if (known(va) && va !== vb) return (va < vb ? -1 : 1) * sign
        return String(a.symbol).localeCompare(String(b.symbol))
    })
}

// ─── The day's watchlist (Roy, 2026-10-22) ────────────────────────────────────

/** The session horizons — day trades: no grade; Argus's confirmed names are the list (Roy, 2026-10-24). */
export const DAY_COLUMNS = Object.freeze(['open', 'mid', 'eod', 'tomorrow'])

/** The board's columns in order — what a day-list row's merged cells are walked in. */
export const COLUMN_ORDER = Object.freeze(['open', 'mid', 'eod', 'tomorrow', 'week'])
const CHECKPOINT_ORDER = ['premarket', 'preopen', 'mid', 'eod', 'close']

/** In play now · building · setting up — the backend's `status` (hotlist.columns rowStatus), best first. */
export const STATUS_LABEL = Object.freeze({ in_play: 'In play', building: 'Building', setting_up: 'Setting up' })
export const STATUS_TITLE = Object.freeze({
    in_play:    'In play now — moving on the tape or on a fresh story',
    building:   'Building — money arriving: 5-day volume well above its 50-day pace, on a rising week (a past day only: no longer a way in since 2026-10-24)',
    setting_up: 'Setting up — quiet today, with a known date ahead (a run-up: out before the report)',
})

/**
 * The row's status. Rows from before the field existed: a graded session column is in play, a week
 * cell with a material story too, the rest is setting up.
 */
export function rowStatus(row) {
    if (row?.status && STATUS_LABEL[row.status]) return row.status
    const graded = Object.entries(row?.cells ?? {}).filter(([, c]) => c?.grade)
    if (!graded.length) return null
    if (graded.some(([c]) => c !== 'week') || row.catalyst?.material) return 'in_play'
    return 'setting_up'
}

/** Why the name is on the list, in plain words: the best column's own reason, or null. */
export function rowReason(row) {
    const col = bestColumn(row, COLUMN_ORDER)
    const why = col ? row.cells[col]?.why : null
    return Array.isArray(why) && why.length ? why.join('; ') : null
}

/** The sortable columns of the watchlist, each with the direction it sorts in first. */
export const LIST_SORTS = Object.freeze({
    status: 'asc', symbol: 'asc', price: 'desc', chg: 'desc', vol: 'desc', atr: 'desc', grade: 'desc', earnings: 'asc', found: 'asc',
    // Every column sorts (Roy, 2026-11-20): the most room first, the best result first, the most target still open first.
    room: 'desc', result: 'desc', target: 'desc',
})

// The grade a row sorts on: THIS column's on a horizon's list (what the cell shows), else its best column's.
const _grade = (row, column = null) => {
    const col = column && row.cells?.[column]?.grade ? column : bestColumn(row, COLUMN_ORDER)
    if (!col) return -1
    const c = row.cells[col]
    return GRADE_RANK[c.grade] * 1000 + (c.range?.open_sky ? 99 : (c.range?.atr_mult ?? 0))
}
// The column a row SHOWS on this list (rowView's rule): this horizon's when it is graded there, else its best.
const _shownCell = (row, column) => {
    const col = column && row.cells?.[column]?.grade ? column : bestColumn(row, COLUMN_ORDER)
    return { col, cell: col ? row.cells?.[col] ?? null : null }
}
// Room: open sky is the most; then the ATR multiple (the % when there is none).
const _room = (row, column) => {
    const r = _shownCell(row, column).cell?.range
    if (!r) return null
    if (r.open_sky) return 1e6
    return Number.isFinite(r.atr_mult) ? r.atr_mult : Number.isFinite(r.pct) ? r.pct / 100 : null
}
// Result: ✓ reached, then ↑ up, ↓ down, ✗ missed — each by its move; a window still open (or not scored) has none yet.
const RESULT_TIER = Object.freeze({ reached: 3, up: 2, down: 1, missed: 0 })
const _result = (row, column) => {
    const { col } = _shownCell(row, column)
    const res = col ? row.results?.[col] : null
    if (!res || !(res.state in RESULT_TIER)) return null
    const move = res.state === 'missed' ? res.mfe_pct : res.ret_pct
    return RESULT_TIER[res.state] * 1e4 + (Number.isFinite(move) ? move : 0)
}
// Target: what is still open toward the analyst's target, from his read (reads: symbol → read; only This week has them).
const _target = (row, _column, reads) => {
    const t = reads?.get?.(row.symbol)?.target
    return Number.isFinite(t?.open_pct) ? t.open_pct : null
}
const SORT_KEY = {
    status:   (r) => { const i = Object.keys(STATUS_LABEL).indexOf(rowStatus(r)); return i < 0 ? 9 : i },
    symbol:   (r) => r.symbol ?? '',
    price:    (r) => r.price,
    chg:      (r) => r.gap_pct,
    vol:      (r) => (Number.isFinite(r.rvol) ? r.rvol : null),
    atr:      (r) => r.atr_pct,
    grade:    _grade,
    earnings: (r) => r.next_earnings ?? null,
    found:    (r) => { const i = CHECKPOINT_ORDER.indexOf(r.first_seen); return i < 0 ? null : i },
    room:     _room,
    result:   _result,
    target:   _target,
}

/**
 * The watchlist sorted by one column. Missing values sort LAST in either direction (a name with no
 * earnings date is not "the soonest"); ties keep Argus's picks first, then the symbol. Pure — a new array. `column`: a
 * horizon's list — the grade and the tie-break's pick are THAT column's (code review 2026-10-24).
 */
export function sortList(rows, key, dir, column = null, reads = null) {
    const by = SORT_KEY[key] ?? SORT_KEY.status
    const get = (r) => by(r, column, reads)   // grade, room and result read THIS column; target reads the analyst's reads
    const picked = (r) => (column ? pickFor(r, column) : r.pick) ? 0 : 1
    const sign = (dir ?? LIST_SORTS[key] ?? 'asc') === 'desc' ? -1 : 1
    const known = (v) => v != null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))
    return [...(rows ?? [])].sort((a, b) => {
        const va = get(a), vb = get(b)
        if (known(va) !== known(vb)) return known(va) ? -1 : 1
        if (known(va) && va !== vb) return (va < vb ? -1 : 1) * sign
        return picked(a) - picked(b) || String(a.symbol).localeCompare(String(b.symbol))
    })
}

/** The catalyst as a short chip: "drift · positive", "not material", or null without a label. */
export function catalystChip(catalyst) {
    if (!catalyst) return null
    return catalyst.material ? `${catalyst.type} · ${catalyst.surprise}` : 'not material'
}

/**
 * The row's earnings chip, or null. A week cell holding the report inside its window carries
 * `exit_before` (Roy, 2026-10-22): the trade is a run-up INTO the report, and the chip says to be out
 * before it instead of only showing the date.
 */
export function earningsChip(row, read = null) {
    if (!row?.next_earnings) return null
    const exit = Object.values(row.cells ?? {}).some(c => c?.grade && c.exit_before)
    const date = row.next_earnings.slice(5)
    // Prometheus's HOLD (runup-reads.md §2 (b)): the report is part of the trade — the chip says so instead.
    if (exit && holdsThrough(read)) {
        return { text: `E ${date} · hold through`, title: `Earnings ${row.next_earnings} — the analyst says hold through the report${read.through_report.why ? `: ${read.through_report.why}` : ''}`, exit: false, hold: true }
    }
    return exit
        ? { text: `E ${date} · out before`, title: `Earnings ${row.next_earnings} — a run-up into the report: be out before it`, exit: true }
        : { text: `E ${date}`, title: 'Next earnings', exit: false }
}

/**
 * "Build with Mentor" on a row → the hand-off candidate (`handoffTurn`'s input), or null when it names nothing. A board
 * row rides as a reference to its board and column, a Swing / Long term row as which list; the server reads the facts
 * back. It opens RISK-BASED (the thesis lens) — a hand-off carries no setup of the user's, so the server opens it in
 * that mode by itself; no lens rides from here (backend docs/design/mentor-modes.md, 2026-11-01).
 */
export function hotlistHandoff(row, column, board) {
    const book = BOOK_ORDER.includes(column)
    if (!row?.symbol || !column || (!book && !board?.id)) return null
    return {
        ticker:           row.symbol,
        direction:        'long',                      // the board is long side only (daily-names.md §9)
        thesis:           handoffRead(row, column),
        ...(book ? { book: { column } } : { hotlist: { board: board.id, column } }),
    }
}

/** The read Mentor's opening sentence carries for a row: Argus's pick note, else the board's own why. */
export function handoffRead(row, column) {
    // A book row hands Mentor the house's thesis in numbers — the rating, the valuation and its date — and the chain's reason.
    // "valued at", not "target": this sentence is sent as the USER's, and a "target" in their mouth was built as their
    // take-profit (NXST, 2026-10-31). Prometheus's price is a valuation over its horizon; the take-profit is the chart's.
    if (BOOK_ORDER.includes(column)) {
        const head = [row?.rating ? `rated ${row.rating.replace('_', ' ')} by the analyst` : null,
            Number.isFinite(row?.target) ? `valued at ${row.target.toFixed(2)}${row.target_date ? ` by ${row.target_date}` : ''}` : null].filter(Boolean).join(', ')
        const why = row?.origin?.why ?? null
        return [head ? `${head} (a ${BOOK_LABEL[column].toLowerCase()} name)` : null, why].filter(Boolean).join(' — ') || null
    }
    if (row?.pick?.why) return row.pick.why
    // A DAY BOARD row (no cells, no grade — HotlistDayBoards): why it is in play, and its freshest headline (Roy, 2026-11-12).
    if (!row?.cells) {
        const n = row?.catalyst?.news?.[0]
        const parts = [Array.isArray(row?.why) && row.why.length ? row.why.join('; ') : null, n?.title ? `the news: ${n.title}` : null].filter(Boolean)
        return parts.length ? parts.join(' — ') : null
    }
    const why = row?.cells?.[column]?.why
    return Array.isArray(why) && why.length ? why.join('; ') : null
}

/**
 * A row's sparkline (Roy, 2026-10-22): the last daily closes as a line, today's price as a dot at the
 * right edge, and the level the row's best grade measures its free range to as a dashed line — all on
 * one scale, so a gap shows as a jump and the room overhead as the gap to the dash. Pure; null when
 * there are too few closes to draw. → `{ line, dot, levelY, up, changePct }` in a w × h box.
 */
export function sparkGeometry(closes, { price = null, level = null, w = 90, h = 28, pad = 3 } = {}) {
    const pts = (Array.isArray(closes) ? closes : []).filter(Number.isFinite)
    if (pts.length < 2) return null
    const now = Number.isFinite(price) ? price : pts.at(-1)
    const all = [...pts, now, ...(Number.isFinite(level) ? [level] : [])]
    const lo = Math.min(...all), hi = Math.max(...all)
    const span = hi - lo || 1
    const y = (v) => +(h - pad - ((v - lo) / span) * (h - 2 * pad)).toFixed(1)
    // The closes fill the box up to a small gap; the dot (today) sits at the right edge.
    const right = w - pad - 4
    const x = (i) => +(pad + (i / (pts.length - 1)) * (right - pad)).toFixed(1)
    return {
        line:      pts.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join(' '),
        dot:       { x: w - pad, y: y(now) },
        levelY:    Number.isFinite(level) ? y(level) : null,
        up:        now >= pts[0],
        changePct: +(((now - pts[0]) / pts[0]) * 100).toFixed(1),
    }
}
