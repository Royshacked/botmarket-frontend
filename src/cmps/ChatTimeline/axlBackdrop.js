// AXL'S BACKDROP (Roy, 2026-12-03: "let's try it — make it reversible"): a faint photo of a desk — laptop, notebook, a
// hand with a pen (Pixabay #620817, public/backdrops/credits.json) — across the workspace below the header, full behind
// Axl's chat and fading out over the Menu and Info columns; stronger while the chat is EMPTY (the welcome), fainter once
// the conversation starts (Roy, the same day). In colour on the dark themes, in grey on white (axlBackdrop.scss).
//
// TWO SWITCHES:
//   • the USER'S CHOICE (Profile → Appearance → Chat backdrop: Desk photo / None — customHooks/useAxlBackdrop.js), stored
//     and synced like every UI preference;
//   • AXL_BACKDROP = false turns it off for EVERYONE, whatever they chose — the class is never set, nothing else changes.
// Removing it for good is this file, axlBackdrop.scss (all its styling, across the three columns), useAxlBackdrop.js, the
// Profile row, the 'axlBackdrop' preference key, and their lines in ChatTimeline.jsx.

export const AXL_BACKDROP = true

/**
 * The chat's backdrop classes: only the main chat, `is-empty` while nothing has been said; none when switched off or
 * the user chose `none`. Pure.
 */
export function backdropClass({ scope = 'main', empty = false, choice = 'desk' } = {}, on = AXL_BACKDROP) {
    if (!on || choice === 'none' || scope !== 'main') return ''
    // The picture by its own class (axlBackdrop.scss picks the file): the desk unless the user chose another.
    const pic = choice === 'storm' ? ' chat-timeline--bd-storm' : ''
    return `chat-timeline--backdrop${pic}${empty ? ' is-empty' : ''}`
}
