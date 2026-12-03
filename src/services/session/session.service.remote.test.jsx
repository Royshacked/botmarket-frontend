import { describe, it, expect, vi, beforeEach } from 'vitest'

// .jsx for vitest's scope (see vite.config). A desk's commit is a WRITE (Roy, 2026-12-03: the Forecast mode's QUBT
// Confirm saved on the server while the screen said "timeout of 30000ms exceeded"): it waits past the 30 s read cut-off.

const post = vi.fn()
vi.mock('../http.service', () => ({
    httpService: { post: (...a) => post(...a), get: vi.fn(), patch: vi.fn() },
    apiError: (err) => err?.message ?? 'error',
}))

const { sessionService, COMMIT_MS } = await import('./session.service.remote.js')

beforeEach(() => { post.mockReset() })

describe('a commit', () => {
    it('posts the press with the commit timeout, well past 30 s', async () => {
        post.mockResolvedValueOnce({ result: {}, rev: 3 })
        await sessionService.act('ses_1', { agent: 'forecast', action: 'generate', rev: 2 })
        const [url, body, opts] = post.mock.calls[0]
        expect(url).toBe('api/sessions/ses_1/act')
        expect(body).toEqual({ agent: 'forecast', action: 'generate', args: {}, rev: 2 })
        expect(opts.timeout).toBe(COMMIT_MS)
        expect(COMMIT_MS).toBeGreaterThan(30000)
    })
})
