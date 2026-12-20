# 34: Matches page: unset times and the open points of ticket 28

**What to build:** The user's answers to the open questions in ticket 28's `## Comments`, for the match-finding wizard's matches step (`src/routes/create/scrape/matches*`). (1) click-tt's `00:00` means "time not set yet": the list shows "–" instead of `00:00`. Strongly typed: the scraper/model represents "no time" explicitly, not as the string `"00:00"`. Follow where the selected match's time flows on (the Postponement's original match date/time, iCal, the Organizer head, the join/opponent heads, `extractClubId`/`fetchClubMeetings`) and decide consistently; keep the behaviour there unchanged unless it would show a wrong `00:00` to the user, and record in `## Comments` what an unset time means downstream. Screen readers get a meaningful name for "–" ("time not set" / "Zeit noch offen" or similar), en/de. (2) Long team names may wrap to a third line on phones: accepted, nothing to build. (3) click-tt's lone "t" marker (home right exchanged) stays hidden: nothing to build.

This replaces an earlier user decision ("show midnight" for `00:00` as a rare exception) for the matches list: `00:00` turned out to be common there (most `team.html` rows).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The scraper turns a `00:00` time cell into an explicit typed "no time" value (not the string `"00:00"`); a scraper unit test covers a `00:00` fixture row.
- [ ] The matches list shows "–" for an unset time, with a meaningful accessible name (en/de); component spec covers it.
- [ ] Downstream uses of the selected match's time (original match date/time, iCal, Organizer/join/opponent heads, Planning Window, club meetings) are checked; none shows a wrong `00:00`; what an unset time means there is recorded in `## Comments`, behaviour otherwise unchanged.
- [ ] Decision (2) is recorded in `## Comments` and, if `docs/ux-guidelines.md` describes the matches row, there.
- [ ] Decision (3) is recorded in `## Comments` and as a short comment next to the scraper's marker parsing.
- [ ] e2e on the matches step asserts what the user / screen reader sees for an unset time; axe passes.
- [ ] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the matches step (1280 and 390 px).

## Comments
