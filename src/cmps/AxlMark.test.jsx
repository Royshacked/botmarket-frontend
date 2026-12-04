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

    it('the favicon is the rock and the robot file is gone', () => {
        const root = path.resolve(__dirname, '../..')
        expect(fs.readFileSync(path.join(root, 'index.html'), 'utf8')).toContain('href="/img/axl-rock.svg"')
        expect(fs.existsSync(path.join(root, 'public/img/axl-rock.svg'))).toBe(true)
        expect(fs.existsSync(path.join(root, 'public/img/axl-bot.svg'))).toBe(false)
    })
})
