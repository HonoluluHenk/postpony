# 24: Planning Window follow-ups

**What to build:** The open points of ticket 23 (see its `## Comments`), decided by the user. (1) While the Planning Window is open, the single-date form still accepts a date after the window's last day; only Generate's To is capped. Cap the single date the same way: the server rejects a date after the last day with a field validation error next to the field, worded like the generator's "at most 4 weeks after the original match" error; the client date picker gets the last day as its max date if that is cheap. One rule: the shared `planningWindowEnd` in `src/lib/proposed-dates-generator.ts`, no second copy. The last day itself stays as ticket 23 built it (the note shows on the last day; no special case). (2) In a window-ended Draft, the bookmark line is hidden, and the "window has ended" note names the window's last day in the locale's date format (en/de, German "du", no "!").

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The single-date form rejects a date after the Planning Window's last day with a field error next to the field (en/de, generator wording style; no-anchor case worded like the generator's); a date on the last day is still accepted. The rule reads `planningWindowEnd`, no second copy.
- [ ] If the client date picker supports a max date cheaply, the single-date picker cannot pick a day after the last day.
- [ ] A window-ended Draft hides the bookmark line; the "window has ended" note names the last day in the locale's date format.
- [ ] Unit tests with a pinned clock; one e2e for the single-date rejection as the user sees it (by role/name, axe passes); no time-dependent baselines.
- [ ] GLOSSARY.md and arc42 updated (the §11.2 entry about the uncapped single date is resolved); the ux-reviewer has checked the Organizer page (window open with the error; window ended in Draft).
