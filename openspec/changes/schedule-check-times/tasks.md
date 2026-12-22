# Tasks

Specs: `specs/clash-check`, `specs/organizer-page`, `specs/opponent-page`. Design decisions are cited as D1–D8.

## 1. Record Check Times

Blocked by: none

- [x] 1.1 `src/lib/models.ts`: add `CHECK_SOURCES`, `CheckSource`, `CheckTimes` and the required `Postponement.checkTimes` (D1); `aSession` in `src/lib/__test-utils__/builders.ts` defaults it to `{}`; `src/lib/clashes.ts` gets the pure `oldestCheckTime(checkTimes, sources)` (D5). — verify: unit, `npx vitest run src/lib/clashes.spec.ts src/lib/__test-utils__/builders.spec.ts` covers the earliest of several, a source without a time, and no time at all.
- [x] 1.2 `src/lib/session-store.ts`: `checkTimes` in `PostponementSchema` with `v.isoTimestamp()`, `CURRENT_SCHEMA_VERSION` 3, the default in `normalize()` (D6). — verify: unit, `npx vitest run src/lib/session-store.spec.ts` covers a version-2 blob with clash data and counts, with clash data only, with neither, with an empty `createdAt`, a second read that changes nothing, and a malformed time refused with its field path.
- [x] 1.3 `src/lib/clashes.ts`: `applyClashCheckResult`, `mergeOwnSideClashes` and `withVenueOccupancy` take `checkedAt` and set the Check Times of the table in D2. — verify: unit, `npx vitest run src/lib/clashes.spec.ts` covers each function, including a result without occupancy leaving `venueOccupancy`'s time alone.
- [x] 1.4 The four check handlers pass `app.clock().now()`: both add paths in `src/routes/edit/id/proposed-dates-post.ts`, `src/routes/edit/id/refresh-clashes-post.ts`, `src/routes/opponent/refresh-clashes-post.ts`. — verify: unit (handler specs with `fixedClock`), `npx vitest run src/routes/edit/id/edit-handlers.spec.ts src/routes/opponent/opponent-handlers.spec.ts` covers the four scenarios of "A schedule check records its Check Times".
- [ ] 1.5 arc42 §5: the model row and the `clashes.ts` row name the Check Times and their three sources. — verify: the section states which function sets which time.

## 2. A failed check is reported once

Blocked by: 1

- [ ] 2.1 Edit views: `CheckNotice` and its text table replace `refreshError` and `clashDataStale` in `src/routes/edit/id/proposed-dates-section.tsx` (D4, without `occupancy-kept`); rename the key `clash_data_stale` to `clash_check_failed` with its new text (design, UI text) in `src/locales/en.json` and `src/locales/de.json`. — verify: unit, `npx vitest run src/routes/edit/id/proposed-dates-section.spec.tsx src/locales` shows each notice as one `role="alert"` paragraph and no notice without the value.
- [ ] 2.2 `withClashCheck` in `src/routes/edit/id/proposed-dates-post.ts` returns the Postponement with its notice and stops setting the mark; both add paths pass the notice as an extra. — verify: unit, `edit-handlers.spec.ts` covers "Failed check while adding dates" and "Adding dates without a partial update" of specs/clash-check, and that the saved Postponement carries no trace of the failure.
- [ ] 2.3 `src/routes/edit/id/refresh-clashes-post.ts`: a failed re-check (`outcome.state !== 'ok'`) saves nothing and picks its notice by the D4 table; no "Schedule check refreshed" on a failure. — verify: unit, `edit-handlers.spec.ts` covers "Failed refresh" and "Failed refresh without earlier results" of specs/organizer-page with `store.save` not called, for a transient and a non-transient error.
- [ ] 2.4 Remove `clashDataStale` from `src/lib/models.ts`, `PostponementSchema`, the builders and `src/routes/edit/id/render-edit-partials.tsx`. — verify: `npx tsc --noEmit` is clean; unit, `session-store.spec.ts` loads a blob with `clashDataStale: true` and the loaded Postponement has no such key.
- [ ] 2.5 arc42 §6 (propose and refresh flows) and §8 (transient scrape failures): the mark is gone, a failed check is reported in its response only. — verify: neither section mentions `clashDataStale`; `grep -rn clashDataStale src docs/arc42` finds nothing.
- [ ] 2.6 Opponent page: the notice (D4) replaces `refreshError` in `src/routes/opponent/refresh-clashes-post.ts`, `run-opponent-command.ts`, `render-opponent.tsx` and `opponent.tsx`. — verify: unit, `opponent-handlers.spec.ts` covers "Refresh failure never blocks saving" and "Failed re-check without earlier results" of specs/opponent-page; `opponent-page.spec.tsx` renders each notice as one alert.

## 3. Keep the Venue Occupancy count

Blocked by: 1, 2

- [ ] 3.1 `applyClashCheckResult` in `src/lib/clashes.ts`: keep a date's count when the result has none for it; test the limit against the result only (D3). — verify: unit, `clashes.spec.ts` covers "Kept count at the limit", "Occupancy is unavailable", "Organizer's re-check keeps the count" and "The next successful check replaces the count" of specs/clash-check.
- [ ] 3.2 The `occupancy-kept` notice: the kept-count predicate in `src/lib/clashes.ts`, the new key `venue_occupancy_refresh_failed` (design, UI text), and both organizer-side paths passing it. — verify: unit, `edit-handlers.spec.ts` covers "Venue Occupancy count kept" of specs/organizer-page and "A date added during the failure" of specs/clash-check; `proposed-dates-section.spec.tsx` renders the alert.
- [ ] 3.3 Opponent Captain's home-side re-check with a failed home-club fetch. — verify: unit, `opponent-handlers.spec.ts` covers "Home club's schedule cannot be fetched" of specs/opponent-page: counts kept, "Schedule check refreshed", home team's Check Time moved, home club's not.
- [ ] 3.4 arc42 §6 (a failed home-club fetch keeps the counts; the limit acts on a fresh count only) and §11: rewrite risk R7 to the remaining risk and point it at `openspec/specs/clash-check`; delete `.scratch/venue-occupancy-reliability/`. — verify: R7 links to no `.scratch` file; `ls .scratch/venue-occupancy-reliability` fails.

## 4. Check Time in the re-check tooltip

Blocked by: 1

- [ ] 4.1 `src/lib/clock.ts`: the conversion of a stored instant to the Swiss wall-clock ISO string (D5). — verify: unit, `npx vitest run src/lib/clock.spec.ts` covers a winter and a summer instant.
- [ ] 4.2 Organizer page: the data builder in `src/routes/edit/id/render-edit-partials.tsx` supplies the formatted oldest Check Time of all three sources once both teams have one; the tooltip in `proposed-dates-section.tsx` gets its changed text and ends with the new text `clash_check_last_checked` (en, de); the button gets `id="edit-refresh-clashes"`. — verify: unit, `proposed-dates-section.spec.tsx` and `edit-handlers.spec.ts` cover the scenarios of "The refresh tooltip names the Check Time" in the first render and in a partial, including the tooltip without a time.
- [ ] 4.3 Opponent page: the same in `src/routes/opponent/render-opponent.tsx` and `opponent.tsx`, with the Opponent Captain's own side only, the new text `clash_check_refresh_own_tooltip` and `id="opponent-refresh-clashes"`. — verify: unit, `npx vitest run src/routes/opponent/opponent-page.spec.tsx src/routes/opponent/opponent-handlers.spec.ts` covers the scenarios of "The re-check tooltip names the own side's Check Time".
- [ ] 4.4 e2e, browser level because the evidence is a tooltip on hover and focus: one test in `e2e-tests/clash-checks.e2e.ts` and one in `e2e-tests/opponent-captain.e2e.ts` pin the test clock, run a check with the keyboard, assert that the button still has the focus and read "Last checked: …" from its description; each adds one `toBeAccessible()` scan with the tooltip open, unless an existing test already scans that open tooltip. — verify: both tests are green in the final `npm run verify` (task 5.1); subagents do not run e2e.
- [ ] 4.5 arc42 §5: both captain pages' descriptions name the Check Time in the re-check tooltip. — verify: the section says which time each page shows.
- [ ] 4.6 The `ux-reviewer` agent reviews both captain pages as built, at 390 px and 1280 px, in English and German: the open tooltip covers nothing needed next, the notices wrap. — verify: every finding is fixed or put to the user.

## 5. Integration

Blocked by: 1, 2, 3, 4

- [ ] 5.1 Run the full gate on the integration branch. — verify: `npm run verify` (lint → test → build → e2e) is green and coverage is at or above 95% for every metric.

## Workflow follow-up

- Done (2026-12-22): the `ux-plan-review` lifecycle action; all nine points were accepted and are part of the artifacts.
- Implement by `.agents/skills/implement/SKILL.md`: one subagent per task group, a commit after each task.
- On archive: set ADR-0035 to Accepted, bump the "last verified against commit" line in `docs/arc42/README.md`, and add the ADR-0035 reference to `openspec/specs/clash-check/spec.md`.
- `normalized-postponement-storage` starts only after this change is archived (design D7).
