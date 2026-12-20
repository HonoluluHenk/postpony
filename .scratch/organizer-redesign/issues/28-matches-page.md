# 28: Matches page: compact phone rows and the postponed marker

**What to build:** The user's decisions on the match-finding wizard's matches step ("Choose the match to reschedule", `src/routes/create/scrape/matches-*`). (1) Every match row keeps its filled "Select": all matches are equal choices, none is preferred, so a list of equal choices may each carry a filled button. Documented as an explicit exception to "One filled button per view" in `docs/ux-guidelines.md`; the e2e filled-button guardrail asserts it on this page instead of skipping it. (2) Phone (390 px): each match is compact (date and time; home – guest; Select on the row), no per-field labels, still a real table a screen reader reads. Desktop stays as is. (3) click-tt's "v" after the time ("16:00 v", confirmed by the user: "verschoben", postponed) is parsed by the scraper into a typed flag, not left in the time string, and shown as a readable "Postponed" label (en/de, informal, no "!") instead of the raw "v". Report any other markers found in the fixtures.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The scraper parses the time cell into a bare `HH:MM` time and a `postponed` boolean; the "v" (also within "t/v") sets it. Unit tests on the fixtures with the "v".
- [ ] The matches step shows "Postponed" / "Verschoben" next to the time of a postponed match, never the raw marker. Component specs.
- [ ] Phone: each match takes two lines (date and time; home – guest with Select), no per-field labels, table semantics kept. Desktop unchanged.
- [ ] `docs/ux-guidelines.md` names the matches step as an exception to "One filled button per view"; the e2e asserts one filled Select per match.
- [ ] e2e at 390 px asserts what the user sees (by role/name); axe passes. Only affected baselines generated and looked at; ux-reviewer run on the matches page at 1280 and 390 px.

## Comments
