# 01: Improve Venue Occupancy scrape reliability

**What to build:** Make the home-club meeting data used by Venue Occupancy more reliable, and define how the app represents missing or stale data. Inspect bounded retries, a last-known snapshot, or another recovery strategy; a scrape failure must never be represented as a zero count.

**Blocked by:** None.

**Status:** needs-triage

- [ ] Identify why Venue Occupancy is unavailable, including an inapplicable club schedule, missing season window, and transient click-tt or transport failure.
- [ ] Choose and implement a recovery strategy that improves the chance of obtaining an occupancy snapshot without blocking team Clash checks or Proposed Date saves.
- [ ] Distinguish fresh, stale, and unavailable Venue Occupancy; never present a stale snapshot as fresh or treat missing data as zero.
- [ ] Keep Venue Occupancy Limit enforcement from auto-deselecting a date when no usable count exists.
- [ ] Cover successful retrieval, transient failure/recovery, and the no-applicable-source case with tests.

## Comments

- Current `computeClashesForSession` degrades a failed or inapplicable home-club scrape to an absent occupancy snapshot; team Clash checks continue independently.
