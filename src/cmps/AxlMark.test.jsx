import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import fs from 'node:fs'
import path from 'node:path'
import { AxlMark, SMALL_UNDER } from './AxlMark.jsx'
import { BotAvatarGlyph } from './AxlHub/AgentGlyphs.jsx'

// AXL'S MARK (Roy, 2026-12-04): the rock in place of the robot — the simple drawing under SMALL_UNDER px, the full badge
// from it up; every copy its own ids, so two on a page never share a gradient or a clip.
describe('AxlMark', () => {
    it('the simple drawing under SMALL_UNDER, the full badge from it up', () => {
        const at = (size) => render(<AxlMark size={size} />).container.querySelector('svg')
        expect(at(SMALL_UNDER - 1).getAttribute('data-axl-mark')).toBe('small')
        expect(at(SMALL_UNDER).getAttribute('data-axl-mark')).toBe('full')
        expect(at(16).getAttribute('width')).toBe('16')
    })

    it('a stylesheet-sized mark (className) is the full badge and writes no size of its own', () => {
        const svg = render(<AxlMark full className="chat-timeline__mark" />).container.querySelector('svg')
        expect(svg.getAttribute('data-axl-mark')).toBe('full')
        expect(svg.getAttribute('class')).toBe('chat-timeline__mark')
        expect(svg.getAttribute('width')).toBeNull()
    })

    it('two marks on one page never share an id, and every url(#…) points at its own copy', () => {
        const { container } = render(<><AxlMark full /><AxlMark full /><AxlMark size={18} /></>)
        const ids = [...container.querySelectorAll('[id]')].map(e => e.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const svg of container.querySelectorAll('svg')) {
            const own = new Set([...svg.querySelectorAll('[id]')].map(e => e.id))
            const refs = [...svg.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1])
            expect(refs.length).toBeGreaterThan(0)
            for (const r of refs) expect(own.has(r)).toBe(true)
        }
    })

    it("Axl's avatar is the mark at the avatar's size", () => {
        const svg = render(<BotAvatarGlyph agentKey="axl" size={26} />).container.querySelector('svg')
        expect(svg.getAttribute('data-axl-mark')).toBe('small')
        expect(svg.getAttribute('width')).toBe('26')
    })

    it("the sea, foam, ring and disc follow the accent: each such part has a class, and every class a rule (2026-12-05)", () => {
        const css = fs.readFileSync(path.resolve(__dirname, 'AxlMark.css'), 'utf8').replace(/\s+/g, ' ')
        // The rock's greys are its own; the water's turquoise family, the ring and the disc are the accent's.
        const WATER = new Set(['#0F1C1F', '#132528', '#0B1315', '#2FB8B0', '#165A5E', '#164247', '#133B40', '#134E52', '#1B6B70',
            '#48D1CC', '#5CE1D6', '#6EE7D8', '#7CEEE2', '#8BF3E8', '#A5FAF0', '#3EF4E8'])
        for (const size of [18, 64]) {
            const svg = render(<AxlMark size={size} />).container.querySelector('svg')
            const parts = [...svg.querySelectorAll('[fill^="#"], [stroke^="#"], [stop-color^="#"]')]
            expect(parts.length).toBeGreaterThan(5)
            for (const el of parts) {
                const hex = el.getAttribute('fill') ?? el.getAttribute('stroke') ?? el.getAttribute('stop-color')
                const cls = el.getAttribute('class')
                if (!cls) { expect(WATER.has(hex), `${hex} has no accent class`).toBe(false); continue }
                expect(cls).toMatch(/^axm-[fsc]-/)
                // the rule overrides the attribute it sits beside, from the live accent
                const prop = { f: 'fill', s: 'stroke', c: 'stop-color' }[cls[4]]
                expect(el.hasAttribute(prop)).toBe(true)
                expect(css).toContain(`.${cls} { ${prop}: hsl(from var(--accent, `)
            }
        }
    })

    it('the favicon is the rock and the robot file is gone', () => {
        const root = path.resolve(__dirname, '../..')
        expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toContain('href="/img/axl-rock.svg"')
        expect(fs.existsSync(path.join(root, 'public/img/axl-rock.svg'))).toBe(true)
        expect(fs.existsSync(path.join(root, 'public/img/axl-bot.svg'))).toBe(false)
    })
})
