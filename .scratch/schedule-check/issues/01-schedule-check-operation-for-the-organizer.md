# 01: Schedule Check operation for the Organizer's two reasons

Status: done

**What to build:** One operation runs the Schedule Check when the Organizer proposes dates and when the Organizer re-checks. Both handlers make one call and show the notice the operation chose. Nothing a captain sees, nothing stored, no log line and no request to click-tt changes. Read `.scratch/schedule-check/spec.md` first; it holds every decision and the table of behaviour to keep. This ticket covers the table's first two columns.

**Blocked by:** `.scratch/captain-command/issues/04-propose-dates-on-the-captain-command-module.md`

- [x] The clash-check lib module and its spec are renamed to schedule-check; the `canCheckVenueOccupancy` cases stay.
- [x] The module exports one operation that takes the Postponement, the reason, the clock and a schedule source, and returns the Postponement and a report. The schedule source defaults to the real scraper.
- [x] The reason is a closed union with two members: the Organizer proposed these dates (with their ids), the Organizer's re-check.
- [x] The report is one discriminated union on "something was fetched", as the spec describes. The notice type lives in the lib module; the alert stays in the check-notice partial.
- [x] A check that fetched nothing returns the very Postponement it was given, so nothing is saved.
- [x] The operation reads the clock once, after the fetches succeeded.
- [x] The operation refuses a Confirmed Postponement with `ConfirmedLockError` before it fetches anything. The Organizer's re-check handler has no guard of its own. The "a Confirmed Postponement only gets the snapshot" branch is deleted.
- [x] Proposing dates and the Organizer's re-check make one call each, choose no notice themselves, and return the check's Postponement as a *changed* outcome of the captain command module.
- [x] `computeClashesForSession`, `applyClashCheckResult` and `keepsVenueOccupancy` are private to the schedule-check module. `failedRecheckNotice` lives there too and stays exported until ticket 02.
- [x] The module's spec covers every cell of the table's first two columns with a fake schedule source, a fixed clock and no `vi.mock`.
- [x] The spec asserts "unchanged" as identity, and that the fake was asked nothing for a Confirmed Postponement and for a Match without team identities.
- [x] One spec case each asserts the log lines "Clash check" and "Venue occupancy scrape" with their fields, through a spy on the logger.
- [x] The direct cases of `applyClashCheckResult` and `keepsVenueOccupancy` in the clashes spec are rewritten against the operation, not kept beside it.
- [x] The Organizer's handler spec keeps one successful and one failed check for each of the two callers; their other scraper-mock cases move to the module's spec.
- [x] `clash-checks.e2e.ts`, the rest of the e2e suite and the screenshot baselines pass unchanged.
- [x] ADR-0026 has a dated "names changed" note for the renamed module. arc42 section 05, the Organizer's part of section 06 and `CODING_STANDARDS.md` name the new module.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- From the architecture review of 2026-12-24 (candidate 1). The glossary entry **Schedule Check** was added on 2026-12-25.
- Split from the former single ticket "One operation for the Schedule Check" on 2026-12-25: one ticket per code path, the full check here and the own-side check in ticket 02.
- Done on 2026-12-25 in `6814a563`.
