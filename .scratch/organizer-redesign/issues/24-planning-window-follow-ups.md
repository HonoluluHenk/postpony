# 24: Planning Window follow-ups

**What to build:** The open points of ticket 23 (see its `## Comments`), decided by the user. (1) While the Planning Window is open, the single-date form still accepts a date after the window's last day; only Generate's To is capped. Cap the single date the same way: the server rejects a date after the last day with a field validation error next to the field, worded like the generator's "at most 4 weeks after the original match" error; the client date picker gets the last day as its max date if that is cheap. One rule: the shared `planningWindowEnd` in `src/lib/proposed-dates-generator.ts`, no second copy. The last day itself stays as ticket 23 built it (the note shows on the last day; no special case). (2) In a window-ended Draft, the bookmark line is hidden, and the "window has ended" note names the window's last day in the locale's date format (en/de, German "du", no "!").

**Blocked by:** None

**Status:** done

- [x] The single-date form rejects a date after the Planning Window's last day with a field error next to the field (en/de, generator wording style; no-anchor case worded like the generator's); a date on the last day is still accepted. The rule reads `planningWindowEnd`, no second copy.
- [x] If the client date picker supports a max date cheaply, the single-date picker cannot pick a day after the last day.
- [x] A window-ended Draft hides the bookmark line; the "window has ended" note names the last day in the locale's date format.
- [x] Unit tests with a pinned clock; one e2e for the single-date rejection as the user sees it (by role/name, axe passes); no time-dependent baselines.
- [x] GLOSSARY.md and arc42 updated (the §11.2 entry about the uncapped single date is resolved); the ux-reviewer has checked the Organizer page (window open with the error; window ended in Draft).

## Comments

2026-12-20 (implementation):
- **Single date cap:** a second `v.check` in `buildSingleDateSchema` (`proposed-dates-post.ts`) compares the parsed day with `planningWindowEnd` (the one rule). Field error next to the input (`aria-invalid`, `aria-describedby`, `role="alert"`): en "Date must be at most 4 weeks after the original match" / "… from today" without an original match; de "Datum muss höchstens 4 Wochen nach dem Originalspiel sein" / "… ab heute sein". The last day itself is accepted at any time. The ponytail comment "inside the window a single date is not capped" is gone.
- **Picker:** the input carries `data-max-date` (ISO); `initDatePicker` maps it to air-datepicker's `maxDate` (that day 23:59, so the whole last day can be picked). Only the single-date picker gets it.
- **Ended Draft:** no bookmark line (Voting keeps it). The note names the last day in the page's one date format (`dayLine`: "Sa September 26 2026" / "Sa 26. September 2026"), not the input tokens (09/26/2026). The ux-reviewer pointed out that MM/DD/YYYY is ambiguous for fr/it readers of the English UI and is a second format on the page. The same note in Voting and the 409 for a late single date name the day too (one locale key).
- **e2e moved into the window** (the new cap broke them by design): `organizer-add-dates` and `organizer-workflow-guidance` (20 dates now up to 10.02.2027), `clash-checks` occupancy test (now the 30.03.2027 match, whose window reaches the club meeting), `organizer-date-row` chips test (dropped its 30.03.2027 row, which `clash-checks` covers), `postponement-creation` (now 14.01.2027: an ended Draft hides the bookmark line it checks). New e2e in `organizer-draft`: refused at the field (by role, accessible description, axe), last day accepted. No baselines changed.
- **ux-reviewer** (open Draft with the error, ended Draft; 390/1280, en/de): fixed (1) the error ran over the Venue label at 390 px: the generator's static-error rule now also covers `.add-date-form`; (2) the date format in the note (see above); (3) the calendar title drew the year as icon glyphs (vendor `<i>yyyy</i>` + BeerCSS icon font): `navTitles: {days: 'MMMM yyyy'}` for every date picker. Not done: after a refused submit the picker still shows the refused day as selected (disabled; low). axe 0, Slop Cop 0/14.
- **Open points (product questions from the reviewer):** the field error doesn't name the last day ("on or before Th February 11 2027" would mean changing the generator's To error too); an ended Draft is a dead end: should the scrape wizard warn before you pick a match whose window has already ended? Also seen: the single-date form has no lower bound (past dates are accepted, as before).
