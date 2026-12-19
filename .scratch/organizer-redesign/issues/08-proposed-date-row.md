# 08: Proposed Date row: actions, confirm and chips

**What to build:** Each Proposed Date tells the Organizer what they can do with it. "Hide" and "Delete" are text buttons, Confirm is the only filled button and works only where the Opponent Captain has accepted, and chips appear only when something is wrong or unknown.

**Blocked by:** 07.

**Status:** done

- [x] "Hide" takes a date out of voting and becomes "Show"; a hidden date is dimmed and marked "Hidden". The existing votable toggle is used.
- [x] "Delete" is a text button and keeps its confirmation.
- [x] Confirm is enabled only for votable dates accepted by the Opponent Captain; server-side eligibility checks are unchanged.
- [x] The reason Confirm is unavailable is stated once above the list, only while at least one date cannot be confirmed; the per-date reason paragraph is removed.
- [x] Confirm is the only filled button on the Voting page.
- [x] Each date shows whether the Opponent Captain has accepted it.
- [x] Clash and Venue Occupancy chips render only for exceptions and for "not checked"; when both apply they stay distinct chips.
- [x] E2E covers hide and show, delete with confirmation, confirm on an accepted date, no confirm on an unaccepted one, the single reason, and chips for a clear, an exceptional and an unchecked date.
- [x] Component specs cover the row states.

## Comments

- **Row:** date (weekday, day and month, time, year; the year now also shows on phones, on the Organizer page only), venue as plain text (`VenueChip` with `class="date-venue"`; the polls keep the chip), "Opponent captain: accepted / not accepted yet / hidden" (hidden = the opponent turned their Votable off), exception chips, tallies, dots, then Hide/Show and Delete (`button transparent`) and Confirm (`button`). Hide/Show is a button on the existing visibility endpoint and keeps the id `votable-<id>`, so HTMX restores focus to it. A hidden date is flat (no card fill/shadow), greyed and marked "Hidden". Status messages "Date hidden" / "Date shown".
- **Confirm:** rendered on every row in Voting (also hidden ones), enabled only when votable + opponent-votable + accepted (server unchanged). The reason is one `p#confirm-unavailable` after the sort control, rendered while any date is not confirmable; disabled buttons point at it via `aria-describedby`. A disabled Confirm is neutral grey, not faded indigo, so it does not read as a second filled button. `confirm_not_accepted` reworded ("You can confirm a date once the opponent captain has accepted it and neither side has hidden it.") and still used for the server's refusal message.
- **Chips:** clean chips and the "Accepted" chip removed. `clashes === undefined` always shows "Team schedule: not checked" (also after a failed check; Gotcha 11), `venueOccupancy === undefined` shows the new "Venue occupancy: not checked". Occupancy > 0 stays a chip (warn below the limit, error at it): I read a busy hall as an exception even without a limit. The clean row's `role=group` label is gone; the clash row keeps it.
- **Beyond the ticket:** "Add player" is `button border` (it was filled, which broke "Confirm is the only filled button"); its layout is still 09's. Hand-off 04 → 08: the head's original date now uses the row's parts (`dateParts`), e.g. "Th January 14 8:00 PM 2027".
- **Keys:** new `hide_date`, `show_date`, `date_hidden`, `date_hidden_message`, `date_shown_message`, `opponent_state_{accepted,open,hidden}`, `venue_occupancy_not_checked`. Deleted from both files: `votable_short`, `votable_toggle`, `voting_enabled`, `voting_disabled`, `date_accepted`, `team_schedule_check_clean`, `team_schedule_clean_row_label`, `venue_occupancy_clean`.
- **Tests:** component specs for clear/unchecked/exceptional chips, opponent states, Hide/Show, Delete, Confirm enablement, the one filled button and the single reason. New `organizer-date-row.e2e.ts`. The "not checked" e2e uses a championship without a season ("Sommerliga" in the wizard URL), the only fixture path where Venue Occupancy is never checked; the schedule's not-checked state can't be reached with the fixtures, so only the unit tests cover it. `EditPage` gained `hideButton`/`showButton`/`visibilityButton` (EN/DE names) and lost `votableToggle`/`votableCheckbox`; `filledButtonNames` moved to `semantic-asserts.ts`. Baselines regenerated: `organizer-{draft,voting,confirmed}-{phone,desktop}`, `edit-with-votes`.
- **Left in place:** `TeamTallies` (both teams' counts per row) stays for 09, which owns votes. The opponent page shares only CSS; `.action`/`.action--votable` stay for it, `.action--primary`/`--outline` are gone.
- **ux-reviewer, fixed:** year hidden on phones; disabled Confirm looked filled; chips 8 px off the text edge (BeerCSS chip margin); hidden row dimmed too weakly (tallies greyed too, "Hidden" in primary ink).
- **ux-reviewer, left open:**
  - Exception chips wrap at 390 ("Venue occupancy: 1 other home match at this venue" repeats itself). Shorter copy belongs to the copy pass (02/11).
  - The head date reads oddly on one line ("Th January 14 12:00 AM 2027"), and the English two-letter weekdays ("Th") are an app-wide choice.
  - "Add player" sits 9 px inside its field on desktop (09).
- **Open questions for the user:**
  1. In German the row says "Gegner-Kapitän: angenommen", but the opponent's control and "So funktioniert's" say «Passt uns». Which word should both use?
  2. When only the opponent captain hid a date, should the row also be dimmed and marked "Hidden"? Right now only the Organizer's toggle does that; the row says "Opponent captain: hidden".
  3. click-tt stores `T00:00` when a match has no time, so the head shows "12:00 AM". Should a midnight original time show the date only?
