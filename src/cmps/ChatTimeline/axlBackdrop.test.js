// AXL'S BACKDROP (Roy, 2026-12-03): the main chat only, `is-empty` while nothing is said; the switch off → no class at all.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { backdropClass } from './axlBackdrop.js'

test('backdropClass: the main chat, empty or not; another scope never; switched off, nothing', () => {
    assert.equal(backdropClass({ scope: 'main', empty: true }, true), 'chat-timeline--backdrop is-empty')
    assert.equal(backdropClass({ scope: 'main', empty: false }, true), 'chat-timeline--backdrop')
    assert.equal(backdropClass({ scope: 'dm', empty: true }, true), '')
    assert.equal(backdropClass({ scope: 'main', empty: true }, false), '')
    assert.equal(backdropClass({ scope: 'main', empty: true, choice: 'none' }, true), '', "the user chose None")
    assert.equal(backdropClass({ scope: 'main', empty: true, choice: 'desk' }, true), 'chat-timeline--backdrop is-empty')
    assert.equal(backdropClass({ scope: 'main', empty: false, choice: 'storm' }, true), 'chat-timeline--backdrop chat-timeline--bd-storm', 'calm in the storm')
})

test('the backdrop photo and its credit are there', () => {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../public/backdrops')
    assert.ok(fs.statSync(path.join(dir, 'axl-desk.webp')).size > 10_000)
    assert.ok(fs.statSync(path.join(dir, 'axl-storm.webp')).size > 10_000)
    const credits = JSON.parse(fs.readFileSync(path.join(dir, 'credits.json'), 'utf8'))
    assert.equal(credits['axl-desk'].source, 'pixabay')
    assert.equal(credits['axl-storm'].source, 'roy')
})
