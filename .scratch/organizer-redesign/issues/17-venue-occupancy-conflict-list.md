# 17: Conflict list for Venue Occupancy

**What to build:** On the Organizer page, a Proposed Date whose venue is busy says which other home matches occupy it, not only how many. The Organizer opens the occupancy chip and sees the list inline under the date.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] The occupancy chip of a Proposed Date with other home matches at its venue (`proposed-dates-section.tsx`, from 08) is the summary of a native `<details>`; open, it lists each conflicting match with its local start time and opponent (`venue_occupancy_conflicts_title`, `venue_occupancy_match`). It works with the keyboard and without JS, like 09's vote dots.
- [x] Organizer page only; the Opponent and vote pages keep showing the count.
- [x] The list uses the stored `venueOccupancy.matches` snapshot; no new scrape.
- [x] The leftovers of the old tooltip are deleted: `initOccupancyTooltips` and its helpers in `ui.js` (and the call in `main.js`), its fixtures in `ui.spec.js`, and the `.venue-occupancy` / `.occupancy-tooltip` CSS. `KNOWN_DROPPED_RULES` is empty afterwards.
- [x] Component specs cover the closed and open chip and a date without conflicts; E2E opens the list with the keyboard and checks the match line; the axe matcher passes with it open.
- [x] ux-reviewer has reviewed the row; `npm run verify` passes.

## Comments

Decided in ticket 13: the list was lost when the week-rail redesign `ed89887` stopped rendering `VenueOccupancyInfo`, and `8cde8a5` deleted it as dead. Inline `<details>` instead of the old tooltip because it needs no JS and matches 09. Touches the same `KNOWN_DROPPED_RULES` list as 16; whichever lands second resolves the merge.

2026-12-19 (implementation):
- **Row:** the at-limit occupancy chip is `<summary class="chip chip--error">` of `details.occupancy-conflicts` (chevron like the vote dots); open, the details takes the full line under the chips and lists "8:15 PM vs Port" per stored match (`venue_occupancy_match`, local time via the row's time format). `venue_occupancy_conflicts_title` is the list's `aria-label`, not a visible title (the summary already says it). Below the limit there is still no chip and no list (user decision on 10).
- **Deleted:** `initOccupancyTooltips` + `setOccupancyTooltip` (`ui.js`), its call (`main.js`), both spec blocks (`ui.spec.js`), the `.venue-occupancy*` / `.occupancy-tooltip` CSS, and the then-unused `--warning-container` / `--on-warning-container` tokens (plus their rows in the `css-styling` skill). `KNOWN_DROPPED_RULES` loses `&__title` and `&__list`; the remaining three (`&--votable`, `&__circle`, `&__label`) are ticket 16's, so the list is empty once 16 lands, not by this ticket alone.
- **Tests:** component specs for the closed chip, the list (two matches, EN), German, and no list below the limit. E2E extends the generated-limit test in `clash-checks.e2e.ts` (keyboard open, "8:15 PM vs Port", axe open). `EditPage.occupancyConflicts()` / `occupancyConflictItems()`. No baseline shows the chip, none changed.
- **ux-reviewer, fixed:** chevron overlapping the text (BeerCSS `.chip > i` negative margin); list in soft ink, indented, tabular figures; German title "am Austragungsort" (was "an dieser Halle"); chip padding when it wraps at 390; reduced motion also stops the chevron rotation (vote dots too).
- **ux-reviewer, open questions for the user:** (1) drop the list's `aria-label` (it repeats the summary; the vote dots' list has none)? The key would become unused. (2) A line names only the opponent ("vs Port"), which can read as the own team's match; storing the other home team in the snapshot is a data change outside this ticket. Slop Cop flag `faq_accordion` is a false positive.
- **Not reformatted:** the IntelliJ MCP `reformat_file` targets the main checkout, not this worktree (it reformatted three files there, which I reverted), and the CLI formatter can't run while the IDE is open. Note for 16: that formatter turns nested `&--x` into `& --x`.
