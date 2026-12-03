// THE HEAT MAP'S PHOTOS (Roy, 2026-12-03): every listed code has its file, every file is listed — a tile never points at a
// missing image, and no photo sits unused.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { HEATMAP_PHOTOS, heatmapPhoto } from './heatmapPhotos.js'

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../public/heatmap')

test('heatmapPhotos: the list and the folder agree; a known code gives its path, an unknown one null', () => {
    const files = new Set(fs.readdirSync(DIR).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)))
    assert.deepEqual([...HEATMAP_PHOTOS].filter(c => !files.has(c)), [], 'listed without a file')
    assert.deepEqual([...files].filter(c => !HEATMAP_PHOTOS.has(c)), [], 'a file not listed')
    assert.ok(HEATMAP_PHOTOS.size >= 150)
    assert.equal(heatmapPhoto('S_10'), '/heatmap/S_10.webp')
    assert.equal(heatmapPhoto('99999999'), null)
    const credits = JSON.parse(fs.readFileSync(path.join(DIR, 'credits.json'), 'utf8'))
    assert.deepEqual(Object.keys(credits).sort(), [...HEATMAP_PHOTOS].sort(), 'every photo has its source recorded')
})
