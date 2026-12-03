import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup, fireEvent } from '@testing-library/react'
import { CompanyLogo } from './CompanyLogo.jsx'
import { logoMemory } from './companyLogo.utils.js'

// .jsx for vitest's scope. The logo from /api/logo, the ticker's letter when there is none, nothing asked for a non-company.
afterEach(() => { cleanup(); logoMemory.clear() })

describe('CompanyLogo', () => {
    it("asks the backend for a company's logo, hidden from screen readers (the ticker is written beside it)", () => {
        const { container } = render(<CompanyLogo symbol="aapl" size={16} />)
        const img = container.querySelector('img')
        expect(img.getAttribute('src')).toBe('/api/logo/AAPL')
        expect(container.firstChild.getAttribute('aria-hidden')).toBe('true')
        expect(container.firstChild.style.getPropertyValue('--logo-size')).toBe('16px')
    })

    it('no logo → the first letter, remembered: the next one for that symbol asks nothing', () => {
        const first = render(<CompanyLogo symbol="ZZZQ" />)
        fireEvent.error(first.container.querySelector('img'))
        expect(first.container.textContent).toBe('Z')
        expect(first.container.firstChild.className).toMatch(/company-logo--letter/)
        const again = render(<CompanyLogo symbol="ZZZQ" />)
        expect(again.container.querySelector('img')).toBeNull()
    })

    it('an FX pair or a future is not a company: the letter, nothing asked', () => {
        const { container } = render(<><CompanyLogo symbol="EURUSD" /><CompanyLogo symbol="ES=F" /></>)
        expect(container.querySelector('img')).toBeNull()
        expect(container.textContent).toBe('EE')
    })
})
