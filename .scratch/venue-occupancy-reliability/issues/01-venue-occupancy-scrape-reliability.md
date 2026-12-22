# 01: Handle a missing Venue Occupancy snapshot consistently

**What to build:** Treat a missing or outdated Venue Occupancy snapshot the same way on every path, and show its state to the people who read it. The safety rules are in place (see Comments); what is left is the handling after a failed home-club scrape and its display.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Use one rule for a failed home-club scrape during a re-check. Today the Organizer's re-check removes the previous snapshot (`applyClashCheckResult`, `src/lib/clashes.ts`), while the Opponent Captain's home-side re-check keeps it (`handleOpponentRefreshPost`, `src/routes/opponent/refresh-clashes-post.ts`).
- [ ] Never present a kept snapshot as fresh. The Opponent Captain's home-side re-check keeps the old occupancy and still reports "refreshed". The snapshot stores no check time, and `clashDataStale` covers the two team scrapes only.
- [ ] Keep the reason a date is closed visible. After an Organizer re-check with a failed occupancy scrape, a date that its Venue Occupancy Limit closed stays closed, but its chip reads "not checked".
- [ ] Let voters tell "no other matches" from "not checked". The vote page shows nothing for both (`occupancyClause`, `src/routes/join/vote.tsx`).
- [ ] Decide whether the Organizer needs the cause of "not checked". A permanent cause (no club id, a championship without a season window) and a failed scrape show the same chip; only the second one is worth a re-check.
- [ ] Add a test for failure then recovery: a failed occupancy scrape, then a successful re-check that restores the count.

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
- Recommendation from the review, not yet decided: on a failed occupancy scrape, remove the previous snapshot on both re-check paths. It needs no stored check time and no stale state, and it resolves the first two items; the third item (the chip of a date its limit closed) remains.
