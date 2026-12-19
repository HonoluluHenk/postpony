# 17: Conflict list for Venue Occupancy

**What to build:** On the Organizer page, a Proposed Date whose venue is busy says which other home matches occupy it, not only how many. The Organizer opens the occupancy chip and sees the list inline under the date.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The occupancy chip of a Proposed Date with other home matches at its venue (`proposed-dates-section.tsx`, from 08) is the summary of a native `<details>`; open, it lists each conflicting match with its local start time and opponent (`venue_occupancy_conflicts_title`, `venue_occupancy_match`). It works with the keyboard and without JS, like 09's vote dots.
- [ ] Organizer page only; the Opponent and vote pages keep showing the count.
- [ ] The list uses the stored `venueOccupancy.matches` snapshot; no new scrape.
- [ ] The leftovers of the old tooltip are deleted: `initOccupancyTooltips` and its helpers in `ui.js` (and the call in `main.js`), its fixtures in `ui.spec.js`, and the `.venue-occupancy` / `.occupancy-tooltip` CSS. `KNOWN_DROPPED_RULES` is empty afterwards.
- [ ] Component specs cover the closed and open chip and a date without conflicts; E2E opens the list with the keyboard and checks the match line; the axe matcher passes with it open.
- [ ] ux-reviewer has reviewed the row; `npm run verify` passes.

## Comments

Decided in ticket 13: the list was lost when the week-rail redesign `ed89887` stopped rendering `VenueOccupancyInfo`, and `8cde8a5` deleted it as dead. Inline `<details>` instead of the old tooltip because it needs no JS and matches 09. Touches the same `KNOWN_DROPPED_RULES` list as 16; whichever lands second resolves the merge.
