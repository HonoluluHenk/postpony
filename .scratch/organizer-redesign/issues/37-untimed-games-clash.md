# 37: Untimed games count as a possible Clash

**What to build:** The user's answers to the open questions in ticket 34's `## Comments`. (1) A scraped game without a time (`Match.time` absent: click-tt showed `00:00`, "time not set yet") counts as a possible Clash for every Proposed Date on the same day, whatever the time of day: the app doesn't know when it starts, so it must not show "checked and clear". Timed games keep the 2 h buffer rule. Today an untimed game counts at midnight (`src/lib/clashes.ts`, `src/lib/venue-occupancy.ts`). Venue Occupancy follows the same rule (decide consistently and record the choice); Votable and close rules change only as far as follows from "possible Clash". (2) An untimed game's line puts "time not set" at the end: en "vs Port, time not set", de "gegen Port, Zeit noch offen" (informal, no "!"), on the Organizer and Opponent pages (shared component), and in iCal if clash lines appear there. (3) The Organizer add-date form's error "Please provide a valid date and time" is reworded: no "please"/"bitte", and it names the expected format with the locale's display hint (`TT.MM.JJJJ` / `MM/DD/YYYY`, `src/locales/config.ts`), en and de.

Domain terms: Clash, Venue Occupancy (`GLOSSARY.md`); avoid "conflict".

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Unit tests: an untimed game on the Proposed Date's day is a Clash at any time of day; timed games keep the buffer; an untimed game on another day is none. Venue Occupancy follows the chosen rule, tested the same way.
- [ ] An untimed game's Clash line reads "vs Port, time not set" / "gegen Port, Zeit noch offen" on the Organizer and Opponent pages; component specs cover en and de.
- [ ] The add-date form's invalid-date error has no "please"/"bitte" and names the locale's format (en and de); specs cover it.
- [ ] e2e asserts what the user sees for an untimed same-day game (by role/name); axe passes.
- [ ] Only affected baselines regenerated and looked at.
- [ ] `GLOSSARY.md` and arc42 describe the untimed rule where they describe Clash rules.
- [ ] ux-reviewer has checked the Organizer page.

## Comments
