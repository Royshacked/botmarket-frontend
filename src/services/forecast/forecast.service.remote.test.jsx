import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../http.service.js', () => ({ httpService: { get: vi.fn(), post: vi.fn() } }))
import { httpService } from '../http.service.js'
import { forecastService } from './forecast.service.remote.js'

describe('forecastService — the Covered and Event driven tabs (moved from the Hotlist, 2026-11-29)', () => {
    beforeEach(() => httpService.get.mockReset())

    it('getBook reads the whole book from api/forecast/book; an empty answer is an empty book, picks null', async () => {
        httpService.get.mockResolvedValue({ asof: '2026-11-27', swing: [{ symbol: 'A' }], long_term: [], picks: null, record: {} })
        expect((await forecastService.getBook()).swing).toEqual([{ symbol: 'A' }])
        expect(httpService.get).toHaveBeenLastCalledWith('api/forecast/book')
        httpService.get.mockResolvedValue(null)
        expect(await forecastService.getBook()).toEqual({ asof: null, swing: [], long_term: [], picks: null, record: {} })
    })

    it('getEcho reads the events and the record; getEchoEvent one event by its id, encoded', async () => {
        httpService.get.mockResolvedValue({ events: [{ id: 'e1' }], report: { n: 1 } })
        expect(await forecastService.getEcho()).toEqual({ events: [{ id: 'e1' }], report: { n: 1 } })
        expect(httpService.get).toHaveBeenLastCalledWith('api/forecast/echo')
        httpService.get.mockResolvedValue(null)
        expect(await forecastService.getEcho()).toEqual({ events: [], report: null })
        httpService.get.mockResolvedValue({ event: {} })
        await forecastService.getEchoEvent('ev 1')
        expect(httpService.get).toHaveBeenLastCalledWith('api/forecast/echo/ev%201')
    })
})
