// The situation network's board — pure helpers (SituationPanel.jsx). The Mermaid text is built here from a run, so it
// is testable without a browser: one diagram per tree (its nodes, the branches children hang under, its own links) and
// one of the connections BETWEEN trees (branch → node, docs/design/situation-network.md §4).

export const pct = (p) => (typeof p === 'number' && Number.isFinite(p) ? `${Math.round(p * 100)}%` : '—')
export const usd = (v) => (typeof v === 'number' && Number.isFinite(v) ? `$${v.toFixed(2)}` : '—')

export const SECTION_LABEL = Object.freeze({ regime: 'Regime', policy: 'Policy', money: 'Big money', stories: 'Stories and geopolitics', prices: 'Prices', calendar: 'Calendar' })
export const DECISION_LABEL = Object.freeze({ moves_option: 'Moves an option', new_option: 'New option', new_question: 'New question', resolves: 'Resolves', outside: 'Outside the network', none: 'No change' })
export const REASON_LABEL = Object.freeze({ low_impact: 'low impact', nearly_settled: 'nearly settled', duplicate: 'duplicate', too_far_out: 'too far out', cap: 'over the limit of questions', story_full: 'its story is full', long_full: 'the long places are full', starts_full: 'the starting places were full', reworded: 'reworded', parent_resolved: 'its parent resolved another way' })
// Tree names come as lower_snake ("core_pce"): the short names that are written in capitals are put back (Roy, 2026-11-26:
// "Core pce" read wrong), and the Fed keeps its capital.
const UPPER = new Set(['ai', 'cpi', 'pce', 'ppi', 'gdp', 'us', 'eu', 'uk', 'opec', 'lng', 'ism', 'pmi', 'fomc', 'ecb', 'boj', 'pboc', 'pjm', 'fcc', 'ftc', 'sec', 'fda', 'cms', 'ev', 'evs', 'ipo', 'ipos', 'hbm', 'dram', 'nand', 'gpu', 'gpus', 'cpu', 'usmca', 'nato', 'imf', 'wto', 'mfn', 'ira', 'tsmc', 'ma', 'stb'])
const NAMES = Object.freeze({ fed: 'Fed', nvidia: 'Nvidia', china: 'China', canada: 'Canada', mexico: 'Mexico', iran: 'Iran', japan: 'Japan', europe: 'Europe', hormuz: 'Hormuz', broadcom: 'Broadcom', trump: 'Trump' })
const word = (t) => String(t ?? 'other').split('_').filter(Boolean)
    .map(w => (UPPER.has(w) ? w.toUpperCase() : NAMES[w] ?? w)).join(' ').replace(/^\w/, c => c.toUpperCase())
/** A tree's label; a sector's tree (key `35:drug_pricing`) says its sector. Pure. */
export const TREE_LABEL = (t) => {
    const m = /^(\d{2}):(.+)$/.exec(String(t ?? ''))
    return m ? `${SECTOR_NAMES[m[1]] ?? m[1]} · ${word(m[2])}` : word(t)
}
/** The key a node's tree is grouped by: its tree, inside its sector when it has one. Pure. */
export const treeKey = (n) => ((n?.layer ?? 'macro') === 'macro' ? n.tree : `${n.layer}:${n.tree}`)

/** Mermaid-safe text: no quotes, brackets or pipes; short. Pure. */
export function safe(s, max = 90) {
    const t = String(s ?? '').replace(/["[\]{}|<>#;`]/g, ' ').replace(/\s+/g, ' ').trim()
    return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/** The nodes worth drawing: live and resolved (dropped and split are on the Updates tab). Pure. */
export function drawn(nodes = []) {
    return nodes.filter(n => n.status === 'live' || n.status === 'resolved')
}

/** Nodes grouped by tree, trees in first-seen order → `[[tree, nodes]]`. Pure. */
export function treesOf(nodes = []) {
    const m = new Map()
    for (const n of drawn(nodes)) { const k = treeKey(n); if (!m.has(k)) m.set(k, []); m.get(k).push(n) }
    return [...m.entries()]
}

/** A node's box label: the question, then each option with its number (dormant / woken / resolved marked). Pure. */
export function boxLabel(n) {
    const lines = n.options.map(o => {
        const tag = n.status === 'resolved' ? (n.resolved?.option === o.key ? ' ✓' : '') : (n.woken ?? []).some(w => w.option === o.key) ? ' ⚠ woken' : o.dormant ? ' · dormant' : ''
        // A branch that stops (trees §2): "ends here"; its reason is listed under the tree (endsOf).
        const ends = n.status === 'live' && o.ends ? ' · ends here' : ''
        return `${safe(o.label, 40)} ${pct(o.p)}${tag}${ends}`
    })
    return [safe(n.question), ...lines].join('<br/>')
}

/** The branches of a tree that END, with their reasons (trees §2: every answer a follow-up or "ends here"). Pure. */
export function endsOf(treeNodes = []) {
    return treeNodes.filter(n => n.status === 'live').flatMap(n => n.options.filter(o => o.ends).map(o => ({ node_id: n.node_id, question: n.question, label: o.label, reason: o.ends })))
}

/** What a story is (trees §5.1), from its starting question: a trend, or a trend's cause or rival; else null. Pure. */
export function storyRole(treeNodes = []) {
    const start = treeNodes.find(n => !n.given || !treeNodes.some(x => x.node_id === n.given.node_id))
    if (!start?.role) return null
    if (start.role === 'trend') return 'Trend'
    if (start.role === 'cause' && start.role_of) return `Why ${TREE_LABEL(start.role_of)} keeps going`
    if (start.role === 'rival' && start.role_of) return `What could break ${TREE_LABEL(start.role_of)}`
    return null
}

/**
 * A tree's heading → `{ title, note }`. A trend's cause or rival is titled by what it is ("What could break Nvidia demand",
 * after its sector when it has one), never its tree name too ("Nvidia demand rival", Roy 2026-11-26); a trend is noted
 * as one. Pure.
 */
export function treeTitle(tree, treeNodes = []) {
    const role = storyRole(treeNodes)
    if (!role || role === 'Trend') return { title: TREE_LABEL(tree), note: role }
    const m = /^(\d{2}):/.exec(String(tree ?? ''))
    return { title: m ? `${SECTOR_NAMES[m[1]] ?? m[1]} · ${role}` : role, note: null }
}

const cls = (n) => (n.status === 'resolved' ? 'resolved' : n.kind === 'settled' ? 'settled' : 'open')
/** A tree's outline in the connections diagram: no fill, a thin dashed grey edge, its name in the settled grey. */
const OUTLINE = 'fill:transparent,stroke:#8a919e,stroke-width:1px,stroke-dasharray:3 3,color:#8a919e'
const CLASSES = [
    'classDef open stroke:#5b8def,stroke-width:2px',
    'classDef settled stroke:#8a919e,stroke-width:1px',
    'classDef resolved stroke:#3fae6a,stroke-width:2px,stroke-dasharray:4 3',
]

/** One tree as a Mermaid flowchart: its nodes, the branches their children hang under, and links inside it. Pure. */
export function treeDiagram(treeNodes, links = []) {
    const ids = new Map(treeNodes.map((n, i) => [n.node_id, `n${i}`]))
    const out = ['flowchart LR']
    for (const n of treeNodes) out.push(`  ${ids.get(n.node_id)}["${boxLabel(n)}"]:::${cls(n)}`)
    for (const n of treeNodes) {
        if (n.given && ids.has(n.given.node_id)) {
            const parent = treeNodes.find(x => x.node_id === n.given.node_id)
            const label = parent?.options.find(o => o.key === n.given.option)?.label ?? n.given.option
            out.push(`  ${ids.get(n.given.node_id)} -->|"${safe(label, 30)}"| ${ids.get(n.node_id)}`)
        }
    }
    // Said in the options' own words, not their keys (the 2026-11-23 drive read "bear_market raises cut").
    const labelOf = (id, key) => treeNodes.find(x => x.node_id === id)?.options.find(o => o.key === key)?.label ?? key
    for (const l of links) {
        if (!ids.has(l.from.node_id) || !ids.has(l.to.node_id)) continue
        out.push(`  ${ids.get(l.from.node_id)} -.->|"${safe(labelOf(l.from.node_id, l.from.option), 26)} ${l.shift > 0 ? 'raises' : 'lowers'} ${safe(labelOf(l.to.node_id, l.to.option), 26)}"| ${ids.get(l.to.node_id)}`)
    }
    return [...out, ...CLASSES.map(c => `  ${c}`)].join('\n')
}

/**
 * The connections BETWEEN trees: each tree an outline holding the nodes that take part, and a link drawn as the trees
 * draw theirs — a dotted arrow said in the options' words ("Strikes raises Rises"). The outline is see-through with a
 * thin dashed edge (Roy, 2026-11-23: Mermaid's filled grey boxes clashed with the boxes inside them). → null when no
 * link crosses a tree. Pure.
 */
export function crossDiagram(nodes = [], links = []) {
    const live = new Map(drawn(nodes).map(n => [n.node_id, n]))
    const cross = links.filter(l => live.has(l.from.node_id) && live.has(l.to.node_id) && treeKey(live.get(l.from.node_id)) !== treeKey(live.get(l.to.node_id)))
    if (!cross.length) return null
    const used = [...new Set(cross.flatMap(l => [l.from.node_id, l.to.node_id]))]
    const ids = new Map(used.map((id, i) => [id, `c${i}`]))
    const byTree = new Map()
    for (const id of used) { const t = treeKey(live.get(id)); if (!byTree.has(t)) byTree.set(t, []); byTree.get(t).push(live.get(id)) }
    const out = ['flowchart LR']
    let s = 0
    for (const [tree, ns] of byTree) {
        const sid = `s${s++}`
        out.push(`  subgraph ${sid}["${safe(TREE_LABEL(tree), 40)}"]`)
        for (const n of ns) out.push(`    ${ids.get(n.node_id)}["${safe(n.question, 60)}"]:::${cls(n)}`)
        out.push('  end')
        out.push(`  style ${sid} ${OUTLINE}`)
    }
    for (const l of cross) {
        const f = live.get(l.from.node_id), t = live.get(l.to.node_id)
        const fl = f.options.find(o => o.key === l.from.option)?.label ?? l.from.option
        const tl = t.options.find(o => o.key === l.to.option)?.label ?? l.to.option
        out.push(`  ${ids.get(l.from.node_id)} -.->|"${safe(fl, 26)} ${l.shift > 0 ? 'raises' : 'lowers'} ${safe(tl, 26)}"| ${ids.get(l.to.node_id)}`)
    }
    return [...out, ...CLASSES.map(c => `  ${c}`)].join('\n')
}

/** A long question of a run: answered more than 240 days after it (the backend's horizon.isLong). Pure. */
export const isLong = (n, asOf) => Boolean(n?.resolve_by && asOf) && (Date.parse(n.resolve_by) - Date.parse(asOf)) / 864e5 > 240

/** The two windows of the industry scores: near (the row's own numbers) and far (situation-network-horizons.md). */
export const WINDOWS = Object.freeze([['near', 'Near (0–6 months)'], ['far', 'Far (6–24 months)']])
/** Does this run carry the far window? (A run from before it does not.) Pure. */
export const hasFar = (industries = []) => industries.some(r => r.far)
/** The industries as one window scores them; an industry no path moves there is left out of it. Pure. */
export function inWindow(industries = [], w = 'near') {
    if (!hasFar(industries)) return industries
    const rows = w === 'far' ? industries.filter(r => r.far).map(r => ({ ...r, ...r.far })) : industries
    return rows.filter(r => r.paths?.length)
}

/** The call's bar, as the backend's industries.CALL_AT / CALL_GAP (Roy, 2026-12-09): 60%, 40 points ahead of the other side. */
export const CALL_AT = 0.6, CALL_GAP = 0.4
const reaches = (x, side) => x[side] >= CALL_AT && x[side] - (x[side === 'p_win' ? 'p_lose' : 'p_win'] ?? 0) >= CALL_GAP - 1e-9

/**
 * A CALL, as the backend's industries.callSide: 60%+ to win or lose AND 40 points ahead of the other side, a question still
 * open acting on it (`open`), and the same on the open questions alone (`held`) — an answered event moves the score but
 * cannot make the call. A row from before the marks is taken as it is. Pure.
 */
export function isCall(r) {
    const side = reaches(r, 'p_win') ? 'p_win' : reaches(r, 'p_lose') ? 'p_lose' : null
    return Boolean(side) && r.open !== false && !(r.held && !reaches(r.held, side))
}

/**
 * The industries, the most one-sided first; `calls` are the CALLS among them (isCall). THEMES (level 'theme', backend
 * layers §8.4) apart: `themes` and `themeCalls`, their own series; the MARKET (level 'market', §8.7: SPY, QQQ, IWM)
 * apart too, in its own order. Pure.
 */
export function industryTable(industries = []) {
    const all = [...industries].sort((a, b) => Math.max(b.p_win, b.p_lose) - Math.max(a.p_win, a.p_lose))
    const rows = all.filter(r => r.level !== 'theme' && r.level !== 'market'), themes = all.filter(r => r.level === 'theme')
    const market = industries.filter(r => r.level === 'market')
    return { rows, calls: rows.filter(isCall), themes, themeCalls: themes.filter(isCall), market, marketCalls: market.filter(isCall) }
}

/** A theme row's name without the "(theme)" the network reads. Pure. */
export const themeName = (name) => String(name ?? '').replace(/\s*\(theme\)$/, '')

// THE COMPANY PARTS (backend companyParts.listParts; layers §8.6): a part per opening, its companies and its questions.
const PART_SOURCE = Object.freeze({ call: 'the network calls it', below: 'flagged from below', theme: 'a live theme', heat: 'a theme heating up', big: 'a big event', surprise: 'a surprise the triage passed' })

/** A part's heading: what it is about and what opened it. Pure. */
export function partTitle(p) {
    const what = p.kind === 'co' ? `${p.symbol}${p.companies?.find(c => c.symbol === p.symbol)?.name ? ` ${p.companies.find(c => c.symbol === p.symbol).name}` : ''}`
        : p.kind === 'theme' ? themeName(p.name ?? p.code) : (p.name ?? p.basket ?? p.key)
    return `${what} · ${PART_SOURCE[p.source] ?? p.source}`
}

/** A company question's options in one line: each label at its odds, and where they started when they moved. Pure. */
export function optionsLine(q) {
    return q.options.map(o => `${o.label} ${pct(o.p)}${o.first != null && Math.abs(o.p - o.first) >= 0.005 ? ` (was ${pct(o.first)})` : ''}`).join(' · ')
}

/** Who an option moves, in a few words ("AGNC down large, NLY down small"). Pure. */
export const effectsLine = (effects = []) => effects.map(e => `${e.symbol} ${e.direction} ${e.bucket}`).join(', ')

/** One node's history as a compact line per run. Pure. */
export function historyLines(history = []) {
    return history.map(h => ({ key: h.run_id, when: h.as_of, kind: h.kind, by: h.set_by, text: h.options.map(o => `${o.label} ${pct(o.p)}`).join(' / ') }))
}

// ─── THE LAYERS (docs/design/situation-network-layers.md): a macro layer and one per sector under it ───

export const SECTOR_NAMES = Object.freeze({
    10: 'Energy', 15: 'Materials', 20: 'Industrials', 25: 'Consumer Discretionary', 30: 'Consumer Staples', 35: 'Health Care',
    40: 'Financials', 45: 'Information Technology', 50: 'Communication Services', 55: 'Utilities', 60: 'Real Estate',
})
export const SECTOR_SECTION_LABEL = Object.freeze({ backdrop: 'Macro backdrop', prices: 'Prices', news: 'Its news', policy: 'Its policy', calendar: 'Its calendar' })
/** A node's layer: 'macro' or a sector code (a node from before the layers is macro). Pure. */
export const layerOf = (n) => n?.layer ?? 'macro'
export const LAYER_LABEL = (l) => (l === 'macro' ? 'Macro' : SECTOR_NAMES[l] ?? l)

/** The layers present in a run, macro first, then sectors by code → `[[layer, count of drawn nodes]]`. Pure. */
export function layersOf(nodes = []) {
    const m = new Map([['macro', 0]])
    for (const n of drawn(nodes)) m.set(layerOf(n), (m.get(layerOf(n)) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => (a[0] === 'macro' ? -1 : b[0] === 'macro' ? 1 : a[0].localeCompare(b[0])))
}

/**
 * The nodes to show for a layer: all of them ('all'), or the layer's own nodes plus the nodes OTHER layers link into them
 * from or out to (as context, so a sector is seen with its macro parents). Pure.
 */
export function nodesForLayer(nodes = [], links = [], layer = 'all') {
    if (layer === 'all') return nodes
    const own = new Set(nodes.filter(n => layerOf(n) === layer).map(n => n.node_id))
    const near = new Set(own)
    for (const l of links) {
        if (own.has(l.to.node_id)) near.add(l.from.node_id)
        if (own.has(l.from.node_id)) near.add(l.to.node_id)
    }
    return nodes.filter(n => near.has(n.node_id))
}

/** The dropped list counted per layer → `[[layer, n]]`. Pure. */
export function droppedByLayer(dropped = []) {
    const m = new Map()
    for (const d of dropped) m.set(d.layer ?? 'macro', (m.get(d.layer ?? 'macro') ?? 0) + 1)
    return [...m.entries()]
}

/** The missing-outcomes review's line on the Updates tab: what it added, reworded and followed up. Pure. */
export function outcomesLine(o, nodes = []) {
    const q = (id) => nodes.find(n => n.node_id === id)
    const parts = [
        ...(o.added ?? []).map(a => `added "${a.label}" to ${q(a.node_id)?.question ?? a.node_id}`),
        ...(o.reworded ?? []).map(r => `reworded as ${r.question}`),
        ...(o.followUps ?? []).map(f => { const p = q(f.parent); return `follow-up ${f.question}, if "${p?.options?.find(x => x.key === f.option)?.label ?? f.option}"` }),
    ]
    return parts.length ? parts.join('; ') : "every question's options stood"
}
