# 34: Matches page: unset times and the open points of ticket 28

**What to build:** The user's answers to the open questions in ticket 28's `## Comments`, for the match-finding wizard's matches step (`src/routes/create/scrape/matches*`). (1) click-tt's `00:00` means "time not set yet": the list shows "–" instead of `00:00`. Strongly typed: the scraper/model represents "no time" explicitly, not as the string `"00:00"`. Follow where the selected match's time flows on (the Postponement's original match date/time, iCal, the Organizer head, the join/opponent heads, `extractClubId`/`fetchClubMeetings`) and decide consistently; keep the behaviour there unchanged unless it would show a wrong `00:00` to the user, and record in `## Comments` what an unset time means downstream. Screen readers get a meaningful name for "–" ("time not set" / "Zeit noch offen" or similar), en/de. (2) Long team names may wrap to a third line on phones: accepted, nothing to build. (3) click-tt's lone "t" marker (home right exchanged) stays hidden: nothing to build.

This replaces an earlier user decision ("show midnight" for `00:00` as a rare exception) for the matches list: `00:00` turned out to be common there (most `team.html` rows).

**Blocked by:** None

**Status:** done

- [x] The scraper turns a `00:00` time cell into an explicit typed "no time" value (not the string `"00:00"`); a scraper unit test covers a `00:00` fixture row.
- [x] The matches list shows "–" for an unset time, with a meaningful accessible name (en/de); component spec covers it.
- [x] Downstream uses of the selected match's time (original match date/time, iCal, Organizer/join/opponent heads, Planning Window, club meetings) are checked; none shows a wrong `00:00`; what an unset time means there is recorded in `## Comments`, behaviour otherwise unchanged.
- [x] Decision (2) is recorded in `## Comments` and, if `docs/ux-guidelines.md` describes the matches row, there.
- [x] Decision (3) is recorded in `## Comments` and as a short comment next to the scraper's marker parsing.
- [x] e2e on the matches step asserts what the user / screen reader sees for an unset time; axe passes.
- [x] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the matches step (1280 and 390 px).

## Comments

2026-12-20 (implementation):
- **Type:** `Match.time` is optional: absent means click-tt shows `00:00`, "time not set yet" (also for anything that is not `HH:MM`). `timeCell` became `timeOf` (time) and `postponedOf` (markers) in `click-tt-scraper.ts`; `postponedOf` carries the comment for decision (3): a lone `t` stays hidden. `parseClickTtDateTime(date, undefined)` gives the ISO date alone (`2027-01-14`); `isoHasTime()` in `temporal-utils.ts` tells the two apart.
- **Matches step:** the time cell shows "–" as CSS content (decoration, empty alt text). Its visually hidden text "time not set" / "Zeit noch offen" names the cell. It is CSS, not a span, because beer's `vertical-align: middle` on spans made every row 1.4 px taller. On a phone there is no dash (ux-reviewer: after the date it read as an open range, and the same dash separates the teams); the hidden name stays. The row posts no `time` field; `match-post` accepts `time` only as `HH:MM` and rejects anything else (`""` too).
- **What an unset time means downstream:**
  - Original match date/time: stored as the date alone (`YYYY-MM-DD`; `models.ts` comment). Manually created matches keep a time.
  - Organizer head, Confirmed's "Originally", join head (all `datePartsLine`): the date without a time, "Th January 14 2027". The opponent page shows no original date.
  - Session name and iCal (`formatIsoToLocaleTokens`): the date tokens alone ("Thun vs Ostermundigen – 08/29/2026", "Original match: 29.08.2026").
  - Add one date: empty when there is no time, so no made-up midnight is offered and the format shows as the placeholder (ux-reviewer must-fix: a date-only prefill hid the format and failed with the generic error). A datetime prefill is unchanged.
  - Planning Window (Organizer page and matches step): counts from the date, as before (`PlainDate.from` reads both forms).
  - `extractClubId`/`fetchClubId`: a match without a time is found by date and teams (both sides have no time). `fetchClubMeetings` uses the same `timeOf`.
  - Clashes and Venue Occupancy: unchanged. An untimed game still counts at midnight (`Clash.start` is then the date alone). Its chip line now says "time not set" instead of "12:00 AM" ("Team schedule clash (home): time not set vs Burgdorf"), on the Organizer and opponent pages (`gameStartTime`).
- **Decision (2)** (long team names may wrap to a third line on phones): accepted, nothing built. `docs/ux-guidelines.md` doesn't describe the matches row, so it is recorded only here.
- **Decision (3)** (a lone `t` stays hidden): recorded here and next to `postponedOf`.
- **Tests:** scraper (the 00:00 fixture row has no time; `extractClubId` finds an untimed row), `temporal-utils`, `matches.spec` (hidden name en/de, no posted time), `match-post.spec` (date alone, name, club-id identity without time, `""` rejected), head/prefill/iCal/clash/venue/opponent specs. e2e: the matches step's cells are named "time not set Postponed" / "time not set" (de "Zeit noch offen Verschoben"), no "00:00" anywhere in the list, axe passes (phone test). Heads, the empty add field and the "time not set" clash lines are checked in the existing e2e tests. `date-picker.e2e.ts` now clicks the first pickable day, because the empty field opens the picker on the current month.
- **Baselines:** regenerated the ones that show the fixture match's time: `scrape-matches-{phone,desktop}`, `organizer-{draft,voting,confirmed}-{phone,desktop}`, `join`, `edit-with-votes`. I looked at each; every diff is in the head date, the add field or the time cells. `edit-with-votes` was already stale (it still showed June 2026 dates and passed within tolerance), so it now shows the current dates too.
- **ux-reviewer** (1280/390, en/de), fixed: the date-only prefill (must-fix) and the phone dash.
  Left open, for the user:
  - **A. Clash check vs untimed games:** an untimed game counts at midnight, so with the 2 h buffer a proposed 8:00 PM on the same day shows no chip, and "no chip" claims "checked and clear". Most `team.html` rows are untimed. Should an untimed game on the same day count as a clash (or get its own chip, e.g. "Port plays that day, time not set")? Until then the "time not set" chip line shows up only for dates near midnight.
  - Copy nit: "… time not set vs Port" / "Zeit noch offen gegen Port" might read better as "vs Port, time not set" / "gegen Port, Zeit noch offen". Depends on A.
  - Older, not changed: the add form's error "Please provide a valid date and time" uses "please" and doesn't name the format.

