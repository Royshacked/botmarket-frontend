# Project Context
Frontend for the ar2trade / TRADVICE trading assistant — React + Vite (SCSS, react-router,
react-redux). Talks to the botmarket-backend over `/api` (SSE for every agent chat, WebSocket for
social chat). One page: Axl's hub routes the user into the desks — Mentor (the trade), Atlas
(portfolio), Prometheus (coverage), Echo (events) — and the house's Forecast view (the situation network, every user,
read-only; Pythia asleep and Argus deleted since 2026-11-28 — backend docs/design/forecast-view.md) — whose work lands
as monitored entities, broker orders the user confirms, and cards in social chat; three workspaces
(live · paper · manual). The backend repo holds the domain spec — see its README.md / APP_SPEC.md /
CODE_MAP.md; this repo's own wiring is in `docs/` (start with `docs/README.md`).

# Rules
- Follow existing patterns: components in `src/cmps/`, routed views in `src/pages/`, logic in
  `src/customHooks/`, API calls in `src/services/<x>/<x>.service.remote.js` (never `fetch` directly
  in a component — go through `httpService`).
- Shared mechanism → one place; no duplicated components. When two or more callers need the
  same *mechanism* — a UI shell, a hook, a formatter, an API call — route them through ONE
  component/hook/service instead of copy-pasting (or subtly diverging) it. Before adding a
  second copy, look for the existing one and extend it (props/variants/children). Nuance:
  share the shell, not the content — per-domain copy/payload stays with its caller (e.g. one
  `NotificationCard` shell, but each agent builds its own card body).
- Opening an entity for edit/review READS it by id — `resolveEntity(kind, id)` in
  `src/services/entityResolve.js`, which goes React → service → HTTP → router → controller →
  service → Mongo and back. NEVER resolve one out of a list this client holds, and never fall
  back to a stale row when the read fails: a social-chat card can arrive before its list has
  loaded, and an empty list is indistinguishable from a failed fetch. That is exactly how a
  portfolio review got authored against no holdings — Atlas invented the item ids and every
  accepted change came back `not_found`. A failed read is `null`; tell the user.
- Obey the Rules of Hooks: hooks are unconditional and top-level, same order every render. Changing
  a hook's count/order breaks Fast Refresh and remounts.
- A `[]`-dep `eventBus.on(...)` handler closes over FIRST-RENDER state. If it needs live state,
  read a ref (`positionsRef`, `workspaceRef`) or fetch — never call a render-scoped function that
  reads a list, and never silence the exhaustive-deps warning without doing one of those.
- SCSS uses BEM-ish names: `.cmp__element--modifier`; styles live in `src/assets/styles/cmps/` or
  beside the component. Prefer CSS variables (`var(--...)`) over hardcoded colors.
- Don't fire authed API calls while logged out — gate on `user` (an early 401 triggers the
  httpService redirect loop; see RootCmp).
- Cross-tree state changes that don't share a context use a `window` CustomEvent (e.g.
  `paper-mode-changed`); dispatch on the source, listen in the consuming hook.
- `npm run build` writes into `../botmarket-backend/public/`. If you build to typecheck and aren't
  deploying, discard those artifacts from the backend repo afterward.
- Tests run on **Vitest + React Testing Library** (`npx vitest run`); suites live beside the
  component as `<Cmp>.test.jsx`. Write them after a feature like the backend does.
- The shared shells, before you build a new one: `EntityCard` (one card frame for every kind),
  `IconButton` + its `EditButton` / `DeleteButton` wrappers (every edit/delete/glyph control —
  colour, disabled treatment and stopPropagation live there, not per surface), `makeEntityApi`
  (one REST transport per owner-scoped kind), `useChatStream` (every agent chat).

# Inner QA Loop (run after every implementation)
After producing any code, before considering the task done, check:
1. Does this match existing patterns in the codebase?
2. Does this introduce an unnecessary dependency?
3. Is this more complex than it needs to be — can it be simpler?
4. What existing functionality could this break?
5. Is error handling consistent with the rest of the app?
6. Are there any shared state or side effects that weren't accounted for?

If any of these raise a concern, flag it to the user before moving on.
Do not silently proceed if something feels inconsistent.

# Bug Hunt (run after every new feature)
After implementing a feature, switch to bug-hunting mode:
1. Re-read the code you just wrote as if you didn't write it
2. Look for:
   - Logic errors — does the code actually do what it claims?
   - Edge cases — null/undefined, empty arrays, 0, negative numbers
   - Async issues — race conditions, unhandled promises, missing await
   - React pitfalls — Rules of Hooks, missing/incorrect effect deps, stale closures,
     unstable keys, state updates on unmounted components
   - State mutations — anything modified that shouldn't be (props, Redux state)
   - Error paths — what happens when a request fails, not just when it succeeds
   - Security — unsanitized input rendered, exposed sensitive data, missing auth gating
3. Write a short report: what you found, severity (high/medium/low), suggested fix
4. Ask me before applying any fix

# Conflict Check (run after every new feature)
After the bug hunt, check how the new feature interacts with the rest of the app:
1. Does it touch any shared state, context, Redux store, or global variables?
2. Does it call or modify any hooks/components/services used elsewhere?
3. Does it affect any existing routes, API calls, or data shapes?
4. Could it change behavior other components rely on?

Flag any conflicts found before moving on. Do not silently proceed.

# Docs
- This repo: `docs/README.md` → `architecture.md` (how the app is wired), `hand-offs.md` (the conveyor)
- Backend architecture / behavioral spec: ../botmarket-backend/README.md, APP_SPEC.md, CODE_MAP.md
