import { describe, it, expect } from 'vitest'
import { ADMIN_BOT_IDS, isAdminBotId, BOT_IDS, RETIRED_BOT_IDS } from './agentMeta.jsx'

// The admin-only feeds. SocialChat drops a conversation whose participant is one of these for a
// non-admin, and the backend (chat.service ADMIN_BOT_IDS) hides the same threads server-side —
// the two lists must say the same thing, so this pins what the client says.
describe('admin-only feeds', () => {
    // Prometheus's (`analyst`) was one until his old feed retired, 2026-12-06 (its cards deleted with the old coverage).
    it('Pythia (strategy) is the admin-only feed', () => {
        expect(ADMIN_BOT_IDS).toEqual(['strategy'])
        expect(isAdminBotId('strategy')).toBe(true)
        expect(isAdminBotId('analyst')).toBe(false)
    })

    it('every other live bot stays a feed for everyone', () => {
        for (const id of BOT_IDS.filter(id => !ADMIN_BOT_IDS.includes(id))) {
            expect(isAdminBotId(id)).toBe(false)
        }
        expect(isAdminBotId('u_1')).toBe(false)
    })

    it('an admin-only feed is a LIVE feed, never a retired one', () => {
        for (const id of ADMIN_BOT_IDS) {
            expect(BOT_IDS).toContain(id)
            expect(RETIRED_BOT_IDS).not.toContain(id)
        }
    })
})

// The BOT_ID list itself, pinned against the backend’s.
//
// These two arrays are one fact in two repos and nothing enforces it — a cross-repo import is not
// available here, so this is a PIN, not a live cross-check: it fails when THIS side changes and
// says where to look, which is the half that is checkable. The backend list lives in
// api/chat/chat.service.js.
//
// They once drifted (an id here and not there): postBotCard falls back to Axl for an unknown id
// (its comment: "a missing entry doesn’t error, it misattributes"), and an id absent from
// ADMIN_BOT_IDS puts an admin-only desk’s feed in a trader’s sidebar.
describe('the bot registry', () => {
    it('matches the backend BOT_IDS exactly (api/chat/chat.service.js)', () => {
        // `scanner` (Argus) retired on 2026-11-28 with his deletion (forecast-view.md §7); `analyst` (Prometheus's old
        // feed) on 2026-12-06 (prometheus-company-layer.md §11 step 9).
        expect(BOT_IDS).toEqual(['axl', 'portfolio', 'mentor', 'strategy'])
    })
})
