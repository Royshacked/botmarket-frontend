import { useId } from 'react'
import PropTypes from 'prop-types'
import './AxlMark.css'

// AXL'S MARK (Roy, 2026-12-04: "go for axl icon") — a rock in a calm turquoise sea inside a glowing ring, in place of the
// meditating robot, everywhere Axl is drawn: the header, the sign-in, the chat's greeting, every chat row and avatar, the
// hub, the favicon (public/img/axl-rock.svg) and the phone app icons (public/img/pwa-*.png). Its own colours on every
// theme — it carries its own dark disc. Its sea, foam, ring and disc are in the user's ACCENT (AxlMark.css, 2026-12-05):
// each part's class takes the accent's hue in the mark's own lightness; the hex beside it is the fallback.
//
// TWO DRAWINGS of one picture: Roy's FULL badge (faceted rock, foam, three waves) from SMALL_UNDER px up, and a SIMPLE one
// below it (one peak with a lit face, one wave and its foam line) — the full one is a dark dot at 16–26 px. Inline, so the
// places that size their `svg` keep working; the ids are per copy (useId), so two marks on a page never share a gradient.

/** Under this size (px) the simple drawing is shown. */
export const SMALL_UNDER = 32

function SmallRock({ id }) {
    return (
        <>
            <defs><clipPath id={`${id}c`}><circle cx="32" cy="32" r="29" /></clipPath></defs>
            <circle cx="32" cy="32" r="29" className="axm-f-disc" fill="#0F1C1F" />
            <g clipPath={`url(#${id}c)`}>
                <polygon points="14,46 18,32 21,24 26,19 29,10 33,6 36,13 40,15 43,22 47,28 50,46" fill="#3E555B" />
                <polygon points="33,6 29,10 26,19 21,24 18,32 14,46 30,46 31,28 34,17" fill="#6F8D95" />
                <path d="M2 43 Q17 38 32 43 T62 41 L62 64 L2 64 Z" className="axm-f-sea" fill="#2FB8B0" />
                <path d="M2 43 Q17 38 32 43 T62 41" className="axm-s-foam1" stroke="#A5FAF0" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M6 53 Q22 49 36 53 T62 52 L62 64 L6 64 Z" className="axm-f-sea-mid" fill="#165A5E" />
            </g>
            <circle cx="32" cy="32" r="29" className="axm-s-ring" stroke="#3EF4E8" strokeWidth="3" />
        </>
    )
}
SmallRock.propTypes = { id: PropTypes.string.isRequired }

const FACETS = [
    ['260,48 236,96 248,138 260,112', '#465D63'], ['260,48 260,112 274,78', '#233236'],
    ['226,92 212,124 224,155 248,138 236,96', '#3B5056'], ['212,124 192,152 204,195 224,155', '#2B3D42'],
    ['162,162 192,152 204,195 182,212 158,195', '#4D666D'], ['158,195 182,212 178,255 154,235', '#2D4045'],
    ['144,215 158,195 154,235 142,290 135,280', '#3D5258'], ['154,235 178,255 188,318 162,325 142,290', '#1B282C'],
    ['248,138 224,155 216,225 242,205 256,162', '#486067'], ['256,162 242,205 268,238 278,185 260,112', '#26363B'],
    ['260,112 278,185 294,150 282,115 274,78', '#3C5157'], ['294,104 308,136 294,175 282,115', '#455C62'],
    ['318,122 332,162 314,195 294,175 308,136', '#32464B'], ['332,162 354,166 364,208 334,198', '#475E64'],
    ['334,198 364,208 378,242 352,255 328,215', '#2B3D42'], ['352,255 378,242 386,315 362,310', '#1C292D'],
    ['268,238 222,265 212,282 262,272', '#526C73'], ['262,272 212,282 195,328 248,322', '#34484E'],
    ['268,238 262,272 248,322 282,315 286,262', '#1C292D'], ['212,282 182,312 198,332 222,312', '#445A60'],
    ['182,312 162,348 192,358 198,332', '#26363B'], ['304,268 322,288 332,332 308,338 292,295', '#3B5056'],
    ['292,295 308,338 282,345 282,315', '#1A262A'],
]
const SPRAY = [[152, 312, 2.8], [164, 306, 2.2], [174, 312, 3], [246, 315, 2.5], [258, 311, 3], [271, 314, 2.2], [338, 302, 3], [352, 298, 2.5]]

function FullRock({ id }) {
    return (
        <>
            <defs>
                <radialGradient id={`${id}bg`} cx="50%" cy="35%" r="65%">
                    <stop offset="0%" className="axm-c-bg-in" stopColor="#132528" /><stop offset="100%" className="axm-c-bg-out" stopColor="#0B1315" />
                </radialGradient>
                <filter id={`${id}glow`} x="-15%" y="-15%" width="130%" height="130%">
                    <feGaussianBlur stdDeviation="5" result="blur" />
                    <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
                <linearGradient id={`${id}w1`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" className="axm-c-w1-top" stopColor="#48D1CC" /><stop offset="100%" className="axm-c-w1-low" stopColor="#134E52" />
                </linearGradient>
                <linearGradient id={`${id}w2`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" className="axm-c-foam4" stopColor="#6EE7D8" /><stop offset="100%" className="axm-c-w2-low" stopColor="#1B6B70" />
                </linearGradient>
                <clipPath id={`${id}clip`}><circle cx="256" cy="256" r="218" /></clipPath>
            </defs>
            <circle cx="256" cy="256" r="218" fill={`url(#${id}bg)`} />
            <g clipPath={`url(#${id}clip)`}>
                <path d="M 20 310 Q 75 288 130 308 T 256 304 T 382 310 T 492 296 L 492 480 L 20 480 Z" className="axm-f-deep" fill="#164247" />
                <path d="M 20 310 Q 75 288 130 308 Q 90 305 20 322 Z" className="axm-f-foam5" fill="#5CE1D6" opacity="0.6" />
                <path d="M 382 310 Q 437 290 492 296 L 492 312 Q 440 304 382 310 Z" className="axm-f-foam5" fill="#5CE1D6" opacity="0.6" />
                <polygon points="118,345 135,280 144,215 158,195 162,162 192,152 212,124 226,92 236,96 260,48 274,78 282,115 294,104 308,136 318,122 332,162 354,166 364,208 378,242 386,315 404,335 360,365 165,365" fill="#121B1E" />
                {FACETS.map(([p, f]) => <polygon key={p} points={p} fill={f} />)}
                <polyline points="260,48 236,96 226,92 212,124 192,152 162,162" stroke="#7898A0" strokeWidth="1.8" strokeLinejoin="round" />
                <polyline points="268,238 222,265 212,282 182,312" stroke="#7898A0" strokeWidth="1.8" strokeLinejoin="round" />
                <polyline points="248,138 224,155 216,225" stroke="#6B8A92" strokeWidth="1.4" />
                <polyline points="304,268 322,288 332,332" stroke="#6B8A92" strokeWidth="1.4" />
                <path d="M 132 332 Q 145 316 158 326 Q 168 310 182 324 Q 205 335 232 328 Q 256 316 284 326 Q 312 334 328 316 Q 345 304 362 318 Q 380 310 398 324 L 410 355 L 115 355 Z" className="axm-f-foam2" fill="#8BF3E8" />
                {SPRAY.map(([cx, cy, r]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} className="axm-f-foam2" fill="#8BF3E8" />)}
                <path d="M 30 338 Q 115 318 195 344 Q 275 365 365 332 Q 425 312 482 335 L 482 480 L 30 480 Z" fill={`url(#${id}w1)`} />
                <path d="M 30 338 Q 115 318 195 344 Q 120 332 30 352 Z" className="axm-f-foam2" fill="#8BF3E8" opacity="0.85" />
                <path d="M 245 352 Q 315 348 365 332 Q 425 312 482 335 Q 425 324 365 342 Q 310 358 245 352 Z" className="axm-f-foam2" fill="#8BF3E8" opacity="0.85" />
                <path d="M 45 375 Q 150 350 256 382 Q 355 408 465 362 L 465 480 L 45 480 Z" fill={`url(#${id}w2)`} />
                <path d="M 65 374 Q 160 356 256 382 Q 165 370 65 384 Z" className="axm-f-foam1" fill="#A5FAF0" opacity="0.9" />
                <path d="M 80 415 Q 210 442 365 392 Q 415 382 445 405 L 445 480 L 80 480 Z" className="axm-f-deep" fill="#133B40" />
                <path d="M 140 422 Q 250 434 365 392 Q 260 445 140 432 Z" className="axm-f-foam3" fill="#7CEEE2" opacity="0.8" />
                <path d="M 122 428 Q 134 414 148 424 Q 162 412 176 426 Q 190 420 198 434 L 122 438 Z" className="axm-f-foam4" fill="#6EE7D8" opacity="0.85" />
                <path d="M 275 462 Q 292 444 312 452 Q 328 436 348 446 Q 368 434 385 448 L 360 475 L 270 475 Z" className="axm-f-foam4" fill="#6EE7D8" opacity="0.85" />
            </g>
            <circle cx="256" cy="256" r="218" className="axm-s-ring" stroke="#3EF4E8" strokeWidth="5.5" filter={`url(#${id}glow)`} />
        </>
    )
}
FullRock.propTypes = { id: PropTypes.string.isRequired }

/**
 * Axl's mark at `size` px — the simple drawing under SMALL_UNDER, the full badge from it up. `full` forces the badge where
 * the size comes from a stylesheet (`className`; no width/height is then written).
 */
export function AxlMark({ size = 24, full = false, className = undefined }) {
    const id = `axlmark${useId().replace(/[^a-zA-Z0-9]/g, '')}`
    const big = full || size >= SMALL_UNDER
    // The full badge's circle is 218 of 256 from the centre: its box is cropped to the circle and its glow.
    const viewBox = big ? '24 24 464 464' : '0 0 64 64'
    const dims = className ? {} : { width: size, height: size }
    return (
        <svg className={className} {...dims} viewBox={viewBox} fill="none" aria-hidden="true" data-axl-mark={big ? 'full' : 'small'}>
            {big ? <FullRock id={id} /> : <SmallRock id={id} />}
        </svg>
    )
}

AxlMark.propTypes = {
    size:      PropTypes.number,
    full:      PropTypes.bool,
    className: PropTypes.string,
}
