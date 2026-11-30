import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../http.service.js', () => ({ httpService: { get: vi.fn(), post: vi.fn() } }))
import { httpService } from '../http.service.js'
import { forecastService } from './forecast.service.remote.js'

describe('forecastService — the Covered tab (moved from the Hotlist, 2026-11-29; Event driven gone with Echo, 2026-11-30)', () => {
    beforeEach(() => httpService.get.mockReset())

    it('getBook reads the whole book from api/forecast/book; an empty answer is an empty book, picks null', async () => {
        httpService.get.mockResolvedValue({ asof: '2026-11-27', swing: [{ symbol: 'A' }], long_term: [], picks: null, record: {} })
        expect((await forecastService.getBook()).swing).toEqual([{ symbol: 'A' }])
        expect(httpService.get).toHaveBeenLastCalledWith('api/forecast/book')
        httpService.get.mockResolvedValue(null)
        expect(await forecastService.getBook()).toEqual({ asof: null, swing: [], long_term: [], picks: null, record: {} })
    })

    it('Echo\'s reads went with him (2026-11-30)', () => {
        expect(forecastService.getEcho).toBeUndefined()
        expect(forecastService.getEchoEvent).toBeUndefined()
    })
})
