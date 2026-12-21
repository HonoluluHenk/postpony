# Design

## Context

See proposal.md (Why) for the defect. The pieces involved, as they stand on `main`:

- `onError` (`src/build-app.tsx`) answers a thrown error on a partial request (`HX-Request` set) with `<ErrorContainer globalError={message} isOob={true} />` and the error's status (400, 403, 404, 409, 500). The body holds nothing but that out-of-band element.
- `initHtmx` (`src/public/assets/js/ui.js`) listens to `htmx:beforeOnLoad`. For a 4xx/5xx answer it sets `shouldSwap = shouldSwapErrorBody(responseText)` and `isError = false`. `shouldSwapErrorBody` returns false for an out-of-band-only body, so the empty remainder does not wipe the swap target.
- In the vendored htmx 1.9.12 (`htmx.min.js`, minified) the response handler:
  1. reads `HX-Retarget` and replaces the target *before* `htmx:beforeSwap`;
  2. builds the `beforeSwap` detail by merging the response info over `{shouldSwap: status 2xx/3xx}`, so the `shouldSwap` our `beforeOnLoad` listener set wins;
  3. when `shouldSwap` is true, reads `HX-Reswap` as the swap spec and swaps; out-of-band elements are handled only inside that swap, so a cancelled swap drops them;
  4. pushes a history entry for a boosted request unless `HX-Push-Url: false` (or `HX-Push`/`HX-Replace-Url`) says otherwise, and does so inside the swap branch whatever the status.
- Field validation errors never reach `onError`: handlers render them as normal partials (400) with the fields marked invalid. Those bodies carry non-out-of-band content, so `shouldSwapErrorBody` already returns true for them.
- Every successful partial already re-sends an empty `#error-container` out of band (`PartialLayout`, `renderEditGridPartial`, `renderOpponent`), so a stale alert is cleared by the next successful update.
- `#error-container` is rendered by `Layout` (`src/routes/layouts/main.tsx`) under the site header on every full page, `ErrorPage` included. No element in the app uses `hx-select`.

## Goals / Non-Goals

**Goals:**

- The thrown-error path of every partial request lands its alert in `#error-container`, without touching the swap target.
- One server-side change, no new client code, if the e2e proves it.
- Field validation partials keep their current path and tests.

**Non-Goals:**

- No change to `classifyError`, to the status codes or to which requests are refused.
- No change to the join page's vote save, which answers a race with a confirm by `HX-Refresh`.
- No scroll, focus move or restyle for the alert (proposal Non-goals).

## Decisions

### D1: Retarget the error answer at the error area

For a partial request, `onError` renders `<ErrorContainer globalError={message} />` as normal content (no `hx-swap-oob`) with three response headers:

- `HX-Retarget: #error-container`: the swap lands in the error area, not in the element that sent the request (the date row, `#edit-grid`, `#opponent-view`, `#main-content` for boosted links).
- `HX-Reswap: outerHTML`: the swap spec of the sending element (any modifier, any `innerHTML`) is replaced; the new `#error-container` replaces the old one and keeps its id, so the next successful partial can still clear it out of band.
- `HX-Push-Url: false`: a failed boosted navigation does not push the failed URL into history while the old page stays on screen.

Why it works without client change: the body holds no out-of-band element, so `shouldSwapErrorBody` returns true, the swap runs, and htmx has already swapped the target for `#error-container` (Context, step 1). Status code and message are unchanged.

Alternative considered: `HX-Reswap: none` plus a client change so `shouldSwapErrorBody` lets an out-of-band-only error body through. Rejected as first choice: it needs client code and a second contract, and it depends on how 1.9.12 handles out-of-band content under swap style `none`, which is harder to read in the minified bundle. It stays the fallback if the failing e2e refutes D1.

Alternative considered: keep the out-of-band body and change only `shouldSwapErrorBody` to swap it. Rejected: the empty remainder would then wipe the swap target, the very thing the client guard was written to prevent.

The header names and the target selector live in one place as typed constants next to `onError` (or in `error-container.tsx`, which owns the id), not as string literals spread across files.

### D2: Keep `shouldSwapErrorBody`, change what it is tested for

With D1 the client function needs no code change. Its unit spec states the new contract: an error body without out-of-band content (the retargeted alert) is swapped; a body with field errors and out-of-band parts is swapped; an out-of-band-only body is still not swapped (nothing sends one any more, but the guard keeps a stray one from wiping the target). The spec names the retargeted error container as the case it protects. Should D1 fail, the fallback changes this function and its spec instead.

### D3: Test through real htmx

- New e2e (in `e2e-tests/error-handling.e2e.ts` or a new `stale-tab-refusal.e2e.ts`): two tabs on one Postponement, the Organizer confirms in tab A; tab B acts:
  - Organizer page in tab B, still in Voting: "Hide" on a Proposed Date → alert "Reopen the postponement to change proposed dates or players." by role and text; the row's "Hide" button is still there; axe passes.
  - Opponent page in tab B, still in Voting: tick Accepted → alert "The postponement is confirmed: you can no longer change proposed dates or players."; the status still reads Voting (not re-rendered); axe passes.
  - One German case for the page's language.
  - A success after a refusal clears the alert (for example: reopen in tab A, act again in tab B).
  - The existing pattern for two tabs is `opponent-captain.e2e.ts` ("replaces the Voting steps in a stale tab …").
- The `fetch`-based test "should show HTMX error for invalid updates in edit page" is rewritten to send its request through htmx itself (`htmx.ajax('POST', '/edit/invalid-id/players', { target: '#main-content' })` from `page.evaluate`, or by pointing a real form's `hx-post` at the unknown id), so the vendored htmx and `ui.js` both handle the answer. It asserts the alert by role and text, that `main` still holds the page, and axe.
- The concurrent-save conflict cannot be provoked from two tabs: the version check happens within one request. It is covered at handler level in `src/build-app.spec.ts`: a `ConflictError` on a partial request answers 409, the three headers, and a body with the localized `conflict_reload` alert and no `hx-swap-oob`. Same spec: a non-partial request still gets the full error page.

### D4: Docs

- arc42 8.1: the partial error answer is a retargeted `#error-container` (headers as in D1); `ui.js` swaps it because it carries no out-of-band content.
- arc42 8.5: `#error-container` moves out of the "Out-of-band targets" list for thrown errors (successful partials still clear it out of band).
- arc42 11.2: a row "Refused partial updates showed nothing", fixed by this change.
- ADR-0028: a short dated note under its conflict UX that the notice now lands by retarget, not out of band. The decision itself is unchanged.
- `CLAUDE.md` (Framework patterns, HTMX) and `openspec/config.yaml` context: "errors render via `hx-swap-oob="true"` into `#error-container`" becomes "thrown errors on a partial request are retargeted into `#error-container`".

### No ADR needed

The change is a fix inside the established error path; no domain rule, security, dependency or deploy shape changes. The ADR-0028 note covers the one mechanism an ADR named.

## Risks / Trade-offs

- [The minified htmx behaves differently from the reading above] → The failing e2e comes first (task 1) and decides; the fallback from D1 is ready.
- [An element with `hx-select` would select from the error body] → None exists today. If one is added, send `HX-Reselect: #error-container` too (1.9.12 supports it).
- [A sighted user scrolled down a long page does not see the alert] → Accepted (proposal Non-goals); `role="alert"` announces it. Possible follow-up.
- [The stale view stays stale after the refusal] → Accepted; the message says what to do. Possible follow-up: re-render the view with the alert.
- [A boosted link that fails now shows an alert instead of doing nothing] → Intended: same rule, every partial error shows.

## Migration Plan

None: one server-side change, deployed with the Worker; rollback is a revert.
