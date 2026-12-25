# 02: Opponent Captain's re-check through the Schedule Check operation

Status: ready-for-agent

**What to build:** The Opponent Captain's re-check becomes the third reason of the Schedule Check operation. The opponent handler makes one call and shows the notice the operation chose. With that, the operation is the only way to run a Schedule Check. Nothing a captain sees, nothing stored, no log line and no request to click-tt changes. Read `.scratch/schedule-check/spec.md` first. This ticket covers the table's third column.

**Blocked by:** 01 (Schedule Check operation for the Organizer's two reasons)

- [ ] The reason union has a third member: the Opponent Captain's re-check. The operation works out the Opponent Captain's side from the Postponement.
- [ ] The opponent re-check handler makes one call, has no guard of its own, chooses no notice itself, and returns the check's Postponement as a *changed* outcome of the captain command module.
- [ ] The operation asks for the own team's schedule first, and for the home club's schedule only on the home side and only after the team's schedule arrived.
- [ ] `computeOwnSideCheck`, `mergeOwnSideClashes`, `withVenueOccupancy` and `failedRecheckNotice` are private to the schedule-check module. The clashes module exports calculations only.
- [ ] `FailedRecheckNotice` is gone; the opponent page takes the shared notice type.
- [ ] The module's spec covers every cell of the table's third column, for the home side and the away side, with the fake schedule source and no `vi.mock`.
- [ ] The spec asserts: the other team's Clashes stay; no `votable` switch changes, not even at a Venue Occupancy Limit; the away side leaves Venue Occupancy and its Check Time alone; no home club request follows a failed team fetch.
- [ ] One spec case asserts the log line "Own-side re-check" with its fields.
- [ ] The direct cases of `mergeOwnSideClashes` and `withVenueOccupancy` in the clashes spec are rewritten against the operation, not kept beside it.
- [ ] The opponent handler spec keeps one successful and one failed check; its other scraper-mock cases move to the module's spec.
- [ ] `clash-checks.e2e.ts`, the opponent captain e2e suite, the rest of the e2e suite and the screenshot baselines pass unchanged.
- [ ] The "names changed" note of ADR-0026 names `computeOwnSideCheck` and `mergeOwnSideClashes`. The opponent's part of arc42 section 06 describes the re-check without the old function names.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Split from the former single ticket "One operation for the Schedule Check" on 2026-12-25.
