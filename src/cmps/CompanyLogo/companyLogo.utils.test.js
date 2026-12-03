import { test } from 'node:test'
import assert from 'node:assert/strict'
import { logoSymbol, logoLetter, logoTone } from './companyLogo.utils.js'

// COMPANY LOGOS (Roy, 2026-12-03): which symbols are asked for, the letter without one, the tile a logo sits on.

test('logoSymbol: stock tickers (with a class suffix) are asked for; FX pairs, futures, indexes and junk are not', () => {
    for (const [raw, want] of [['aapl', 'AAPL'], [' BRK-B ', 'BRK-B'], ['BF.B', 'BF.B'], ['GLD', 'GLD'], ['QBTS', 'QBTS']]) assert.equal(logoSymbol(raw), want)
    for (const bad of ['EURUSD', 'BTCUSD', 'XAUUSD', 'ES=F', '/ES', '^SPX', 'BTC/USD', '', null, '1ABC', 'TOOLONGX']) assert.equal(logoSymbol(bad), null, bad)
})

test('logoLetter: the first letter or digit, upper case; "?" for nothing', () => {
    assert.equal(logoLetter('qbts'), 'Q')
    assert.equal(logoLetter('/ES'), 'E')
    assert.equal(logoLetter(''), '?')
})

const px = (n, [r, g, b, a]) => Uint8ClampedArray.from({ length: n * 4 }, (_, i) => [r, g, b, a][i % 4])
const mix = (...parts) => Uint8ClampedArray.from(parts.flatMap(p => [...p]))

test('logoTone: its own background → own; a white mark → a dark tile; a dark mark or a navy one → a light tile; red and other colours → none', () => {
    assert.equal(logoTone(px(100, [30, 120, 200, 255])), 'own')
    assert.equal(logoTone(mix(px(30, [255, 255, 255, 255]), px(70, [0, 0, 0, 0]))), 'dark')
    assert.equal(logoTone(mix(px(30, [10, 10, 10, 255]), px(70, [0, 0, 0, 0]))), 'light')
    assert.equal(logoTone(mix(px(30, [230, 40, 40, 255]), px(70, [0, 0, 0, 0]))), 'none', 'red reads on black')
    assert.equal(logoTone(mix(px(30, [30, 50, 140, 255]), px(70, [0, 0, 0, 0]))), 'light', 'a navy mark (Bath & Body Works) reads on a light tile')
    assert.equal(logoTone(px(50, [0, 0, 0, 0])), 'none', 'nothing drawn')
    assert.equal(logoTone(new Uint8ClampedArray(0)), 'none')
})
