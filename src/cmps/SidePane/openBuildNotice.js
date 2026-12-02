import { showUserMsg } from '../../services/event-bus.service.js'
import { buildOpenNotice } from './buildStatus.js'
import { openSurface } from './sidePane.store.js'

// AN OPEN BUILD (Roy, 2026-12-02 — modes-and-builders.md M20): a new build of the same builder, or New session, is not
// started over it. The client says so in one plain line and opens that builder's pane on the build, where its buttons are.
// One place for every caller: New session, the mode picker, a hand-off doorway, a reopen, a refused route opening.

/** Say "Finish the open … build first — Generate or Dismiss it" and show the builder's pane. */
export function noticeOpenBuild(agent, message = null) {
    if (!agent) return
    showUserMsg({ txt: message || buildOpenNotice(agent), type: 'error' })
    openSurface(agent)
}
