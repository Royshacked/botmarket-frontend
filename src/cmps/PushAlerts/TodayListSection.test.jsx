import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { TodayListSection } from './TodayListSection.jsx'

vi.mock('../../services/preferences.service.js', () => ({ queuePrefSync: vi.fn() }))
const { queuePrefSync } = await import('../../services/preferences.service.js')

afterEach(() => { cleanup(); localStorage.removeItem('todayList'); vi.clearAllMocks() })

describe('TodayListSection', () => {
    it('on unless switched off; switching writes the preference and syncs it', () => {
        render(<TodayListSection />)
        expect(screen.getByText('On')).toBeTruthy()
        fireEvent.click(screen.getByRole('button', { name: 'Turn off' }))
        expect(localStorage.getItem('todayList')).toBe('false')
        expect(queuePrefSync).toHaveBeenCalled()
        expect(screen.getByText('Off')).toBeTruthy()
    })
})
