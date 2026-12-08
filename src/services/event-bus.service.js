export const SHOW_MSG                 = 'show-msg'
export const PORTFOLIO_REVIEW         = 'portfolio-review'
// A portfolio review was resolved (dismissed or accepted) → the portfolio list refetches
// its due-review set so the red edit-pencil clears immediately.
export const REVIEW_RESOLVED          = 'review-resolved'
// Manual (broker-less) fill confirmed from a social-chat FillCard → carries the updated
// idea so the app patches its ideas list + refreshes positions.
export const MANUAL_FILLED            = 'manual-filled'
// Manual portfolio activate / exit triggered from a portfolio row → posts the N-leg
// entry / exit FillCard to social chat (carries { portfolioId }).
export const MANUAL_PORTFOLIO_ACTIVATE = 'manual-portfolio-activate'
export const MANUAL_PORTFOLIO_EXIT     = 'manual-portfolio-exit'
// Paper/live entry-confirm card ("Confirm order") → the app switches to the idea's workspace
// and surfaces the OrderConfirmDialog for it (carries { ideaId }).
export const ENTRY_CONFIRM_OPEN        = 'entry-confirm-open'
// A `setup` (Mentor/Talos) reached its zone. Separate from ENTRY_CONFIRM_OPEN because that one
// resolves the entity out of the loaded IDEAS list, which setups are not in — see MainPage.
export const SETUP_CONFIRM_OPEN        = 'setup-confirm-open'
// Setup-invalidation card "Re-draw it" → reopen the setup in Mentor's chat to re-map it. The entity
// is resolved out of the setups list, the same reason SETUP_CONFIRM_OPEN is its own event.
export const SETUP_INVALIDATION_EDIT   = 'setup-invalidation-edit'
// Entry-confirm card "Dismiss" → park the triggered idea back to 'waiting' (re-armable).
export const ENTRY_CONFIRM_DISMISS     = 'entry-confirm-dismiss'
// Industry-view card "Open industry" → open the calendar on its Forecasts tab (the house answer is
// a STATE, so the card opens the board rather than a chat — there is nothing to revise from here).
export const OPEN_SECTOR_VIEW          = 'open-sector-view'
// The Today list (today-list.md §5): its card, its header button — opens the list's window.
export const OPEN_TODAY_LIST           = 'open-today-list'
// Daily market-brief card "Get the brief" → route to Axl and stream the brief into his thread,
// rather than posting a wall of market prose back into the social chat.
export const MARKET_BRIEF_OPEN         = 'market-brief-open'
// Market-open card "Open the list" → the Floor's queued desk, where work confirmed off-hours (and
// anything the sweep just unparked) is executed one row at a time.
export const OPEN_QUEUED_LIST          = 'open-queued-list'
// Sleeve-sourced card "Resume build" → back to Atlas, on the build the sleeve was sourced FOR: the
// construction thread (threadId) or, for a book that already exists, its edit/review (portfolioId).
export const RESUME_BUILD              = 'resume-build'

// Shared-setup card "Open in Mentor" → open MY Mentor on a plan someone else drew, as a fresh
// worksheet with the plan filled in and the size empty. Payload: { blueprint, note, from, drawnAt,
// drawnPrice } — a portable setup blueprint (services/setup.blueprint.js on the server), never a
// setup ID: a shared plan is a snapshot COPY, not a pointer into the sender's document, which
// carries their accounts, broker and position.
export const SETUP_SHARED_OPEN         = 'setup-shared-open'

// An entity's DETAIL surface, asked for from inside the app: { kind, id }. Raised by the one opener
// (cmps/EntityCard/entityPopup.js) when a separate window is the wrong answer — a phone, where
// `window.open` yields a tab that leaves the installed app and reports no `window.opener` — and
// landed by EntityDetailHost, which opens the same page in place over the still-mounted workspace.
// Never emitted on a desktop: there the pop-out window IS the surface, and it stays one.
export const ENTITY_DETAIL_OPEN        = 'entity-detail-open'

function createEventEmitter() {
    const listenersMap = {}
    return {
        on(evName, listener){
            listenersMap[evName] = (listenersMap[evName])? [...listenersMap[evName], listener] : [listener]
            return ()=>{
                listenersMap[evName] = listenersMap[evName].filter(func => func !== listener)
            }
        },
        emit(evName, data) {
            if (!listenersMap[evName]) return
            listenersMap[evName].forEach(listener => listener(data))
        }
    }
}

export const eventBus = createEventEmitter()

/**
 * A toast. `msg` is `{ txt, type, … }` — or a plain string, an informational line. The string form used to reach
 * UserMsg as-is and render an EMPTY toast (it reads `msg.txt`): three doorways said nothing at all (8f, 2026-10-18).
 */
export function showUserMsg(msg) {
    eventBus.emit(SHOW_MSG, typeof msg === 'string' ? { txt: msg, type: 'info' } : msg)
}

// `opts.title` names the toast's "who" line (the card's bold line); without it the type's own ("Done", "Something went
// wrong") stands.
export function showSuccessMsg(txt, { title } = {}) {
    showUserMsg({ txt, type: 'success', ...(title ? { title } : {}) })
}
export function showErrorMsg(txt, { title } = {}) {
    showUserMsg({ txt, type: 'error', ...(title ? { title } : {}) })
}