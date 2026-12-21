# Proposal

## Why

When the server refuses or fails a partial page update, the user sees nothing. The server sends the message, but the browser throws it away, so the page looks as if the click did nothing. A captain in a stale tab after a confirm, and a captain whose save lost a race, get no answer at all. This breaks the promise of ADR-0030 ("what a status locks, the server refuses too": the refusal has to reach the user) and the conflict notice that ADR-0028 sets out. First reported as an open point in `.scratch/organizer-redesign/issues/40-confirmed-pages-follow-up.md`.

Today the error answer of a partial request holds only out-of-band content. The client cancels the swap of an out-of-band-only error body on purpose, so the empty remainder does not wipe the swap target. In the vendored htmx 1.9.12 a cancelled swap also skips the out-of-band content, so the error area stays empty.

Affected: every error thrown on a partial request. Among them: the Confirmed lock on both captains' pages, the optimistic-lock conflict (409, a concurrent save is dropped silently), a late single date after the Planning Window ended, an unknown Postponement, a wrong password.

## What Changes

- An error answered to a partial page update shows as an alert in the page's error area, in the page's language. The rest of the page stays as it was.
- The central error answer for partial requests changes shape: it is aimed at the error area itself instead of riding out of band. The status codes and the set of refused requests stay the same.
- Field validation errors, which the handlers render as normal partials, keep working unchanged.
- Tests that hid the defect are fixed: a failing e2e through real htmx (two tabs, one per captain's page), the `fetch`-based e2e in `e2e-tests/error-handling.e2e.ts` rewritten to go through htmx, and the client unit spec updated to the new contract.
- arc42 section 8.1 (error handling) and 8.5 (HTMX), and a row in section 11.2, describe the new path.

## Non-goals

- Re-rendering the stale view after a refusal. The message tells the user what to do (reopen, or reload). Recorded as a possible follow-up.
- Undoing the client-side toggle of a checkbox whose request was refused (the Opponent's "Accepted" stays ticked in a stale tab). Found in UX review, deferred by the user; recorded as a follow-up.
- Keeping the alert in view while the user is scrolled down a long page. The error area stays under the site header and a partial update does not scroll (ui-conventions); screen readers announce the alert. Recorded as a possible follow-up.
- Any change to which requests the server refuses, or to the status codes.
- Restyling the error area.
- The join page's vote save that races a confirm: it keeps its full page refresh.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: one added requirement. An error answered to a partial update appears as an alert in the page's error area, in the page's language, and leaves the rest of the page as it was. The error area exists in the initial render of every page.

`postponement` already requires that the Organizer is told to reopen and that the Opponent Captain gets a message that does not suggest reopening (requirement "A Confirmed Postponement is locked until reopened"). Its wording fits; no delta there.

## ADRs

- **ADR-0030** (status-driven Organizer page): honoured, not contradicted. Its rule "what a status locks, the server refuses too" now also reaches the user in a stale tab.
- **ADR-0028** (session store versioning and optimistic locking): honoured in intent. It names the conflict UX a "reload and retry" notice "swapped out-of-band into `#error-container`". The notice still lands in `#error-container`, but no longer out of band. This contradicts the ADR's mechanism, not its decision; the ADR gets a short note naming the new path.
- **ADR-0004** (accessibility, WCAG 2.2 AA): the alert keeps `role="alert"`; axe passes on both captains' pages after a refusal.

## Impact

- Code: `src/build-app.tsx` (`onError`, partial branch); possibly `src/routes/partials/error-container.tsx`; `src/public/assets/js/ui.js` only if the retarget approach fails (see design.md).
- Tests: `src/build-app.spec.ts`, `src/public/assets/js/ui.spec.js`, `e2e-tests/error-handling.e2e.ts`, a new stale-tab e2e for both captains' pages.
- Docs: `docs/arc42/08-concepts.md` (8.1, 8.5), `docs/arc42/11-risks.md` (11.2), a note in ADR-0028, `CLAUDE.md` and the project context line "Errors render via hx-swap-oob" if the mechanism changes.
- No API, dependency, data or deploy change.
