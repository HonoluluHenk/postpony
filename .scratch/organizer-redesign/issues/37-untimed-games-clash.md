# 37: Untimed games count as a possible Clash

**What to build:** The user's answers to the open questions in ticket 34's `## Comments`. (1) A scraped game without a time (`Match.time` absent: click-tt showed `00:00`, "time not set yet") counts as a possible Clash for every Proposed Date on the same day, whatever the time of day: the app doesn't know when it starts, so it must not show "checked and clear". Timed games keep the 2 h buffer rule. Today an untimed game counts at midnight (`src/lib/clashes.ts`, `src/lib/venue-occupancy.ts`). Venue Occupancy follows the same rule (decide consistently and record the choice); Votable and close rules change only as far as follows from "possible Clash". (2) An untimed game's line puts "time not set" at the end: en "vs Port, time not set", de "gegen Port, Zeit noch offen" (informal, no "!"), on the Organizer and Opponent pages (shared component), and in iCal if clash lines appear there. (3) The Organizer add-date form's error "Please provide a valid date and time" is reworded: no "please"/"bitte", and it names the expected format with the locale's display hint (`TT.MM.JJJJ` / `MM/DD/YYYY`, `src/locales/config.ts`), en and de.

Domain terms: Clash, Venue Occupancy (`GLOSSARY.md`); avoid "conflict".

**Blocked by:** None

**Status:** done

- [x] Unit tests: an untimed game on the Proposed Date's day is a Clash at any time of day; timed games keep the buffer; an untimed game on another day is none. Venue Occupancy follows the chosen rule, tested the same way.
- [x] An untimed game's Clash line reads "vs Port, time not set" / "gegen Port, Zeit noch offen" on the Organizer and Opponent pages; component specs cover en and de.
- [x] The add-date form's invalid-date error has no "please"/"bitte" and names the locale's format (en and de); specs cover it.
- [x] e2e asserts what the user sees for an untimed same-day game (by role/name); axe passes.
- [x] Only affected baselines regenerated and looked at.
- [x] `GLOSSARY.md` and arc42 describe the untimed rule where they describe Clash rules.
- [x] ux-reviewer has checked the Organizer page.

## Comments

2026-12-20 (implementation):
- **Rule:** one shared scan, `gamesAroundProposedDate` (`clashes.ts`, was `gamesInBufferedWindow`): a timed game counts inside the ±2 h buffered window as before; an untimed game counts for every Proposed Date whose `dateTimeRange` touches its day (start day to end day, no buffer, so an untimed game the day before a 00:30 date is not counted).
- **Venue Occupancy:** same rule, since it uses the same scan: an untimed home game at the date's venue counts for every Proposed Date on that day. Consequence, by the unchanged close rules: such a game counts towards a Venue Occupancy Limit (a limited date can close), and a newly proposed date with an untimed same-day Clash arrives auto-deselected (ADR-0023). Nothing else about Votable changed.
- **Wording:** `gameLine()` (`proposed-dates-section.tsx`, used by Organizer and Opponent pages) replaces `gameStartTime()`. Keys: `game_line` / `game_line_untimed` (replace the identical `clash_line` and `venue_occupancy_match`), `clash_line_home`/`_away` now take the whole `game`, plus `venue_occupancy_match_teams_untimed` ("Thun vs Köniz II, time not set"). iCal shows no clash lines, so nothing to change there.
- **Errors:** `proposed_date_time_invalid` → "Enter the date and time as MM/DD/YYYY hh:mm am" / "Gib Datum und Uhrzeit als TT.MM.JJJJ HH:mm ein" (`inputHint`). The generator's From/To fields had the same message for a date-only field; they now get `proposed_date_invalid` "Enter the date as MM/DD/YYYY" / "Gib das Datum als TT.MM.JJJJ ein" (`dateHint`).
- **e2e:** `opponent-captain.e2e.ts` now proposes 8:00 PM on the untimed days (25.01, 08.02.2027) and asserts "Team schedule clash (home): vs Port, time not set" etc. on the Organizer page and "vs Solothurn, time not set" on the Opponent page; axe passes. `postponement-editing` and `semantic-structure` used 25.01.2027 / 08.02.2027 as plain dates; they would now clash (and arrive hidden), so they moved to 26.01 / 09.02.
- **Baselines:** only `edit-with-votes` changed (its second date moved from Mo January 25 to Tu January 26); looked at it. A full baseline run after the chip CSS fix left every other PNG byte-identical.
- **ux-reviewer** (Organizer page, 390/1280, en/de; Opponent page glanced): no must-fix. Fixed: German clash chips that wrap touched the border (beer's fixed chip height; now `block-size: auto; min-block-size: 2rem`), and the same form's "Please select a valid venue number" → "Choose a venue from the list" / "Wähle eine Halle aus der Liste". Not done: en hint "hh:mm am" → "hh:mm am/pm" (the `timeHint` comment says "am/pm" doesn't fit the generator's time fields at 390 px). The untimed Venue Occupancy line couldn't be reached in fixtures (no 00:00 game in `club-meetings.html`); covered by the component spec.
- **Open, for the user:**
  - Is "Team schedule clash" too strong for an untimed game? Reviewer suggests saying "Possible clash (home): vs Port, time not set" ("every claim is real").
  - Opponent page chips have no prefix, so the red "vs Solothurn, time not set" never says it's a clash (true for timed lines too). Add e.g. "Schedule clash: …"?
  - Opponent page (not yet redesigned) still shows a "No other games" chip, a long "How it works" with a tip, and the status chip below it.


- 2026-12-20, ticket 41: the Opponent page's "No other games" chip stays by user decision (it says the check ran); the Organizer rows now show it too. Open point closed.
