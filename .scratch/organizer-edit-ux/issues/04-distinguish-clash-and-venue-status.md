# 04: Distinguish Clash and Venue Occupancy

**What to build:** Help the Organizer understand the separate team-schedule Clash and Venue Occupancy information shown for each Proposed Date.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] Proposed Date status text clearly distinguishes team-schedule Clash results from Venue Occupancy results.
- [x] Clean and occupied states explain what was checked, without implying Venue Occupancy has the same effect as a Clash.
- [x] Meaning is not conveyed by color alone.
- [x] Updated user-facing text is localized consistently in supported locale files.
- [x] E2E coverage verifies the visible distinction for clean and occupied/clashing examples.

## Comments

Implemented clear localized schedule and venue status labels with E2E coverage. Commits: `956a5ea`, `669b0c7`, `c9b64b0`.
