# 01: Handle a missing Venue Occupancy snapshot consistently

**What to build:** Treat a missing or outdated Venue Occupancy snapshot the same way on every path, and show its state to the people who read it. A failed home-club scrape keeps the previous snapshot (decided, see Comments). The safety rules are in place; what is left is that one rule on both re-check paths and its display.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Keep the previous snapshot when the home-club scrape fails during a re-check, on both paths. The Opponent Captain's home-side re-check does so already (`handleOpponentRefreshPost`, `src/routes/opponent/refresh-clashes-post.ts`); the Organizer's re-check removes it (`applyClashCheckResult`, `src/lib/clashes.ts`). A date that never had a snapshot stays "not checked".
- [ ] Never present a kept snapshot as fresh, on both paths. Today the Opponent Captain's home-side re-check keeps the old occupancy and still reports "refreshed". The snapshot stores no check time, and `clashDataStale` covers the two team scrapes only: `computeClashesForSession` returns `ok` when only the occupancy scrape failed, which clears the flag.
- [ ] Decide whether a kept count still enforces the Venue Occupancy Limit. The Organizer's re-check closes every date at or above its limit again, so a kept count would close a date the Organizer reopened by hand, on data the check could not confirm.
- [ ] Let voters tell "no other matches" from "not checked". The vote page shows nothing for both (`occupancyClause`, `src/routes/join/vote.tsx`).
- [ ] Decide whether the Organizer needs the cause of "not checked". A permanent cause (no club id, a championship without a season window) and a failed scrape show the same chip; only the second one is worth a re-check.
- [ ] Add tests: a failed occupancy scrape on the Organizer's re-check keeps the previous count and marks it as not fresh; the next successful re-check replaces the count and clears the mark.

## Comments

- Current `computeClashesForSession` degrades a failed or inapplicable home-club scrape to an absent occupancy snapshot; team Clash checks continue independently.
- Review of 2026-12-22, already in place and no longer part of this ticket:
  - A failed scrape is stored as an absent snapshot, never as a zero count.
  - A Venue Occupancy Limit closes no date without a count (`applyClashCheckResult`; tested in `src/lib/clashes.spec.ts`).
  - The occupancy scrape never blocks the team Clash check or the save of a Proposed Date.
  - Every click-tt request has a time limit (`click-tt-fetch-timeout-ms`, 10 s by default).
  - Swallowed occupancy scrape failures are logged with their inputs (`logScrapeFailure`).
  - The Organizer's date row shows a "Venue occupancy: not checked" chip.
  - Tests cover a successful retrieval, a transient failure (upstream error and timeout), a session without a club id, and a championship without a season window.
- Failure rate, reported by the maintainer on 2026-12-22: one failed scrape in the last half year. Bounded retries are therefore dropped from this ticket: the manual re-check is the retry. A missing snapshot comes almost always from a permanent cause, not from a failed scrape.
- Decision by the maintainer on 2026-12-22: a failed attempt keeps the existing data, because old data is probably better than no data. This replaces the review's suggestion to remove the snapshot on both paths. It also settles one finding of the review: a date that its limit closed keeps its count chip after a failed re-check and no longer reads "not checked".
- Recommendation from the review for the limit question, not yet decided: a kept count closes no date. This matches the rule already in place, that a limit closes no date without a count from the current check.
