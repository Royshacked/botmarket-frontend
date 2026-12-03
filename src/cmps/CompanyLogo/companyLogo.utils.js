// COMPANY LOGOS — the page's side (Roy, 2026-12-03; docs/design/forecast-view.md §8e). The backend's /api/logo/<TICKER>
// is FMP, then Massive for its gaps (browser-cached 30 days); here: which symbols are worth asking for, and the TILE a
// logo sits on. Pure, except the per-session memory of what each symbol turned out to be.

/** Symbols worth asking for: a stock ticker. Not FX / crypto pairs (EURUSD, BTC/USD), futures (ES=F, /ES) or indexes (^SPX). */
const STOCK = /^[A-Z][A-Z0-9]{0,5}([.-][A-Z0-9]{1,3})?$/
const PAIR = /^(?:[A-Z]{3}){2}$/
const FX = new Set(['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'NZD', 'CAD', 'CNH', 'HKD', 'SGD', 'SEK', 'NOK', 'MXN', 'ZAR', 'TRY', 'XAU', 'XAG', 'BTC', 'ETH'])

/** The ticker as the logo route takes it, or null when it is not a company's. Pure. */
export function logoSymbol(raw) {
    const s = String(raw ?? '').trim().toUpperCase()
    if (!STOCK.test(s)) return null
    if (PAIR.test(s) && FX.has(s.slice(0, 3)) && FX.has(s.slice(3))) return null
    return s
}

/** The first letter shown when there is no logo. Pure. */
export function logoLetter(raw) {
    return (String(raw ?? '').trim().match(/[A-Za-z0-9]/)?.[0] ?? '?').toUpperCase()
}

/** A colour channel 0–255 → linear light (sRGB), for the WCAG luminance. Pure. */
const linear = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }

/**
 * The TILE for a logo, from its pixels (RGBA, as a canvas gives them), by the mark's WCAG luminance: a logo with its own
 * background (mostly opaque) needs none; a near-white mark on transparency (Visa, AbbVie) goes on a dark tile; a mark
 * with too little contrast against black (under 4:1 — Intel, Palantir, and Bath & Body Works' navy at 3.3; Roy,
 * 2026-12-03: hard to read on black) on a light tile; a coloured mark (Tesla's red 4.7, Meta 4.9, Google 6.8) needs none.
 * → 'own' | 'dark' | 'light' | 'none'. Pure.
 */
export function logoTone(data) {
    let seen = 0, opaque = 0, lum = 0, inked = 0
    for (let i = 0; i < data.length; i += 4) {
        seen++
        const a = data[i + 3]
        if (a > 240) opaque++
        if (a < 60) continue
        inked++
        lum += 0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2])
    }
    if (!seen || !inked) return 'none'
    if (opaque / seen > 0.85) return 'own'
    const mean = lum / inked
    if (mean > 0.6) return 'dark'
    if ((mean + 0.05) / 0.05 < 4) return 'light'
    return 'none'
}

// What each symbol turned out to be this session: a tone, or 'missing' — so a list of fifty asks once and draws at once.
const seen = new Map()
export const logoMemory = {
    get: (s) => seen.get(s),
    set: (s, v) => { seen.set(s, v) },
    clear: () => seen.clear(),
}
