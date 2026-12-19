# 06: Generator grid: time and venue limit side by side

**What to build:** In the Proposed Dates Generator each weekday is one row with its time and its venue limit next to each other, under two column headers. The form is short enough to use one-handed on a phone.

**Blocked by:** 05.

**Status:** done

- [x] Seven fixed weekday rows remain (ADR-0021); each row has a time and a limit with "No limit" and 1–4 (ADR-0029).
- [x] "Time" and the limit are named once as column headers; the limit label is not repeated visibly per row.
- [x] Every time and limit control has an accessible name that includes its weekday.
- [x] The "days without a time are skipped" help text is removed from the page and from both locale files.
- [x] From, To and Venue sit above the weekday rows; errors appear at the field they concern.
- [x] The request shape and the server-side weekday mapping are unchanged; remembered generator values still work.
- [x] The generator fits at 390 px without horizontal scrolling.
- [x] E2E generates dates through the new grid, including a row with a limit; component specs cover the row rendering.

## Comments

- **Markup:** `ol.generate-time-grid` of seven `li.generate-time-row` (weekday | time | limit) under `div.generate-time-head` ("Time", "Venue match limit"; `aria-hidden`, each control has the full name). Controls are `field small border` (40 px) without floating labels. Names: `aria-label` "Time (Mo)" (new key `proposed_dates_generate_time_row_label`), "Venue match limit (Mo)" (existing key, now only the accessible name), "Open time picker (Mo)" (picker key now takes `weekday`). Column header key `proposed_dates_generate_venue_limit_header`. `proposed_dates_generate_help` deleted from both files. Ids, `name="time[]"`/`venueOccupancyLimit[]` order and the request are unchanged, so generator memory works as before.
- **CSS:** shared column template `2rem minmax(0, 12rem) minmax(0, 9rem)`: compact at 1280, both inputs shrink at 390 (no horizontal scroll). From/To/Venue lost BeerCSS's 2rem bottom margin (kept only on `.field.invalid` for the error line); stacked on phones they are `--space-3` apart. Tabular figures in the generator inputs. The old mobile media block and `time-field`/`venue-limit-field` classes are gone.
- **Errors at the field:** an invalid row's error is a `p.error-text` in flow under its row (an absolute BeerCSS error overlapped the next weekday), copy "Enter a valid time" (new key `proposed_dates_generate_time_invalid`; it was the date-and-time message). A From/To schema error no longer also shows the generic form-level message (`proposed-dates-post.ts`); that message stays for errors only a hand-crafted request causes (venue, limit, missing keys). Tampered venue/limit values still report at form level, not at the select.
- **Beyond the ticket (ux-reviewer):** Generate is filled only in Draft (`GenerateForm primary`), bordered from Voting on (one filled button per view); e2e checks it after the generator switches to Voting. `proposed_dates_generate_date_required` lost its "Please" ("Enter a date" / "Gib ein Datum ein").
- **E2E:** the generator layout test now runs at 390: names with weekday, headers once, no help text, limit on the same line right of its time in all seven rows, scrollWidth ≤ 390, then generates with a Saturday limit of 2. `EditPage.generateTimeInputs` / `generateVenueLimitSelects` added. Baselines regenerated: `organizer-draft-{phone,desktop}`, `organizer-voting-desktop`, `edit-with-votes`.
- **ux-reviewer, left open:**
  - Selects (limit, venue, single-date venue) show no dropdown chevron. App-wide, so it belongs to ticket 12's styling.
  - The time input and the select get different focus rings. App-wide too.
  - Focus is lost after a failed Generate (the submit has no id for HTMX to restore). This was already the case before the ticket.
  - The en placeholder "hh:mm aa" shows a raw format token (shared `localeConfig.timeFormat`).
- **Open questions for the user (ux-reviewer):**
  - The header says "Venue match limit", but the glossary term is "Venue Occupancy Limit". Keep it, or use something plainer?
  - Should the default show "–" instead of seven "No limit"? ADR-0029 names "No limit" as the default.
  - Are 40 px rows enough one-handed, or should they be 44–48 px?
- **Found, not fixed (bug, also before this ticket):** in a browser with locale en-US, opening a page with `?lang=de-CH` turns the server's To value "11.02.2027" into "02.11.2027" on the client. The likely cause is the From/To air-datepicker init (`initGeneratorDatePickers`).
