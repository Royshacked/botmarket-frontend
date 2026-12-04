// AXL'S BACKDROP (Roy, 2026-12-03: "let's try it — make it reversible"): "Calm in the storm" — Roy's own picture of a man
// at his laptop on a wet rock, calm while the storm breaks around him ("Axl is the father of peace … trading stable and
// relaxed, not a roller coaster"; public/backdrops/credits.json) — faint across the workspace below the header, full
// behind Axl's chat and fading out over the Menu and Info columns; stronger while the chat is EMPTY (the welcome), fainter
// once the conversation starts. In colour on the dark themes, in grey on white (axlBackdrop.scss). It replaced a desk
// photo (Pixabay #620817) the same day (Roy: "remove the desk img — leave the storm one").
//
// TWO SWITCHES:
//   • the USER'S CHOICE (Profile → Appearance → Chat backdrop: Calm in the storm / AXL rock / None —customHooks/useAxlBackdrop.js), stored
//     and synced like every UI preference;
//   • AXL_BACKDROP = false turns it off for EVERYONE, whatever they chose — the class is never set, nothing else changes.
// Removing it for good is this file, axlBackdrop.scss (all its styling, across the three columns), useAxlBackdrop.js, the
// Profile row, the 'axlBackdrop' preference key, and their lines in ChatTimeline.jsx.

export const AXL_BACKDROP = true

/**
 * The chat's backdrop classes: only the main chat, `is-empty` while nothing has been said; none when switched off or
 * the user chose `none`. Pure.
 */
export function backdropClass({ scope = 'main', empty = false, choice = 'storm' } = {}, on = AXL_BACKDROP) {
    if (!on || choice === 'none' || scope !== 'main') return ''
    // A picture other than the default by its own class (axlBackdrop.scss picks the file): "AXL rock" (Roy, 2026-12-04).
    const pic = choice === 'rock' ? ' chat-timeline--bd-rock' : ''
    return `chat-timeline--backdrop${pic}${empty ? ' is-empty' : ''}`
}
