# Tasks

One ticket, one implementer subagent, worked in order; commit after each task. Implementer gates: `npm run lint` and `npx vitest run` (no e2e in subagents). The lead session runs the single e2e file for the red and green proofs (`npm run build && npx playwright test e2e-tests/<file>` on the host: `npm run e2e:host -- <file>` would still run the whole folder), never several e2e runs in parallel. Coverage stays >= 95% for all metrics. The change completes only when `npm run verify` is green, run once at the end.

## 1. Failing e2e through real htmx

- [x] 1.1 Add a stale-tab e2e for the Organizer page: two tabs on one Postponement with two Proposed Dates, confirm in tab A, choose "Hide" on a Proposed Date in tab B (still Voting); expect `getByRole('alert')` with "Reopen the postponement to change proposed dates or players.", the row's "Hide" button still present, and `toBeAccessible()` — verify: the lead runs the file and it fails on the missing alert (red recorded in the commit message)
- [x] 1.2 Add the same for the Opponent page: Opponent tab B opened in Voting, Organizer confirms in tab A, tab B ticks Accepted; expect the alert "The postponement is confirmed: you can no longer change proposed dates or players.", the status still "Voting", and `toBeAccessible()` — verify: fails on the missing alert
- [x] 1.3 Add a German case (Organizer page, `?lang=de-CH`) expecting the German `confirmed_changes_closed` text in the alert — verify: fails on the missing alert
- [x] 1.4 Rewrite "should show HTMX error for invalid updates in edit page" in `e2e-tests/error-handling.e2e.ts` to send the request through htmx (`htmx.ajax('POST', '/edit/invalid-id/players', { target: '#main-content' })` via `page.evaluate`, no `fetch`, no hand-injected HTML); expect the alert "Session not found" by role, `main` still showing the page's content, and `toBeAccessible()` — verify: fails on the missing alert

## 2. Retarget the error answer

- [x] 2.1 In `onError` (`src/build-app.tsx`), answer a partial request with `<ErrorContainer globalError={message} />` (no out-of-band) and the headers `HX-Retarget: #error-container`, `HX-Reswap: outerHTML`, `HX-Push-Url: false`, with the header names and the selector as typed constants owned next to `ErrorContainer`; status and message unchanged — verify: `src/build-app.spec.ts` asserts, for a partial request, 409 + the three headers + the localized `conflict_reload` alert without `hx-swap-oob` for a `ConflictError`, the same shape for a `StateError` (404) and a 500, and the full error page for a non-partial request
- [x] 2.2 Update `src/public/assets/js/ui.spec.js` to the new contract (D2): the retargeted error container is swapped, a field-error body with out-of-band parts is swapped, an out-of-band-only body is still not swapped, each case named for what it protects — verify: `npx vitest run src/public/assets/js/ui.spec.js` green
- [x] 2.3 Lead turns the e2e of group 1 green — verify: the lead runs the new e2e file and `e2e-tests/error-handling.e2e.ts`, all pass; if 1.1–1.4 stay red, switch to the fallback in design.md D1 (`HX-Reswap: none` plus a client change), and after two refuted fixes hand over to the `app-debug-hard-problems` agent
- [x] 2.4 Add an e2e: after a refusal in tab B, reopen in tab A, then "Hide" in tab B succeeds and the alert is gone — verify: the lead runs the file, it passes
- [x] 2.5 Check that field validation errors still show at their field: the existing single-date and generator e2e (`organizer-add-dates.e2e.ts`, `proposed-date-generator.e2e.ts`) and their handler specs stay unchanged and green — verify: `npx vitest run src/routes/edit` green; the e2e run in 3.4 covers the rest

## 3. Docs and full gate

- [x] 3.1 Update arc42: 8.1 (partial error answer is a retargeted `#error-container`; `ui.js` swaps it because it has no out-of-band content), 8.5 (`#error-container` stays an out-of-band target only for clearing by successful partials), 11.2 (new row "Refused partial updates showed nothing", fixed by this change) — verify: `npx prettier --check docs/arc42/08-concepts.md docs/arc42/11-risks.md` green and the text names the three headers
- [x] 3.2 Add a dated note to ADR-0028 under its conflict UX (the notice now lands by retarget, not out of band; decision unchanged), and update the HTMX line in `CLAUDE.md` and the error sentence in `openspec/config.yaml` context — verify: `npm run lint` green (skill links, prettier)
- [x] 3.3 Have the `ux-reviewer` agent check the alert in a stale tab on the Organizer and the Opponent page, at 390 and 1280 px, en and de — verify: no open findings, or each fixed and looked at again (2026-12-21: the alert passed in all 8 cases; finding "Accepted checkbox stays ticked after a refusal" deferred by the user to the follow-up below; finding "players" vs "roster" fixed in 3.4)
- [x] 3.4 Unify the two refusal messages on the glossary term Player (user decision after 3.3): `opponent_confirmed_changes_closed` says "proposed dates or players" / "Termine oder Spieler" like `confirmed_changes_closed`, not "the roster" / "Aufstellung" — verify: `npx vitest run src/routes/opponent` green; the lead runs `e2e-tests/stale-tab-refusal.e2e.ts`, it passes
- [x] 3.5 Run the full gate once — verify: `npm run verify` green (lint, unit + browser tests with coverage >= 95%, build, e2e); report the counts

## Workflow follow-up

- Possible follow-up: re-render the stale view together with the alert after a refusal.
- Follow-up (user decision 2026-12-21): undo the client-side toggle of a checkbox whose request was refused (Opponent page: "Accepted" stays ticked after a refusal in a stale tab), for example on `htmx:responseError` in `ui.js`. Part of re-rendering the stale view, or a fix of its own.
- Possible follow-up: keep the alert in view when the user is scrolled down a long page.
- Archive the change after review; `ui-conventions` gains the new requirement on archive.
