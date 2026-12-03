import { useState } from 'react'
import PropTypes from 'prop-types'
import { logoSymbol, logoLetter, logoTone, logoMemory } from './companyLogo.utils.js'
import './CompanyLogo.scss'

// A COMPANY'S LOGO beside its ticker (Roy, 2026-12-03; forecast-view.md §8e) — the company page, the Forecast view's
// lists, the Menu's lists and Axl's chat. The backend's /api/logo (FMP, then Massive); the ticker's first letter when there
// is none, and for what is not a company (FX, futures). Decorative: the ticker is always written beside it.

/** The logo's tone from its pixels (same origin, so the canvas may read them); 'none' when it cannot be read. */
function toneOf(img) {
    try {
        const n = 24
        const c = document.createElement('canvas')
        c.width = n; c.height = n
        const ctx = c.getContext('2d', { willReadFrequently: true })
        if (!ctx) return 'none'
        ctx.drawImage(img, 0, 0, n, n)
        return logoTone(ctx.getImageData(0, 0, n, n).data)
    } catch { return 'none' }
}

export function CompanyLogo({ symbol, size = 20, className = '' }) {
    const sym = logoSymbol(symbol)
    const known = sym ? logoMemory.get(sym) : 'missing'
    const [state, setState] = useState(known ?? 'loading')
    const shown = known ?? state
    const style = { '--logo-size': `${size}px` }
    if (shown === 'missing') {
        return <span className={`company-logo company-logo--letter ${className}`.trim()} style={style} aria-hidden="true">{logoLetter(symbol)}</span>
    }
    return (
        <span className={`company-logo company-logo--${shown} ${className}`.trim()} style={style} aria-hidden="true">
            <img src={`/api/logo/${encodeURIComponent(sym)}`} alt="" loading="lazy" decoding="async" draggable="false"
                onLoad={e => { const t = toneOf(e.currentTarget); logoMemory.set(sym, t); setState(t) }}
                onError={() => { logoMemory.set(sym, 'missing'); setState('missing') }} />
        </span>
    )
}
CompanyLogo.propTypes = { symbol: PropTypes.string, size: PropTypes.number, className: PropTypes.string }
