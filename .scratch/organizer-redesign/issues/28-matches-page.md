# 28: Matches page: compact phone rows and the postponed marker

**What to build:** The user's decisions on the match-finding wizard's matches step ("Choose the match to reschedule", `src/routes/create/scrape/matches-*`). (1) Every match row keeps its filled "Select": all matches are equal choices, none is preferred, so a list of equal choices may each carry a filled button. Documented as an explicit exception to "One filled button per view" in `docs/ux-guidelines.md`; the e2e filled-button guardrail asserts it on this page instead of skipping it. (2) Phone (390 px): each match is compact (date and time; home – guest; Select on the row), no per-field labels, still a real table a screen reader reads. Desktop stays as is. (3) click-tt's "v" after the time ("16:00 v", confirmed by the user: "verschoben", postponed) is parsed by the scraper into a typed flag, not left in the time string, and shown as a readable "Postponed" label (en/de, informal, no "!") instead of the raw "v". Report any other markers found in the fixtures.

**Scope addition (user, 2026-12-20):** Keep showing all matches, played ones included. Warn on the matches whose Planning Window has already ended (picking one would mint a dead-end Draft): a short label on the row, de "Vorbei" (user's wording), its long text ("4-Wochen-Fenster abgelaufen") as an accessible tooltip that keyboard and screen-reader users reach too. The row stays selectable. The rule is the shared `planningWindowEnded`/`planningWindowEnd` (`src/lib/proposed-dates-generator.ts`), no second copy.

**Blocked by:** None

**Status:** done

- [x] The scraper parses the time cell into a bare `HH:MM` time and a `postponed` boolean; the "v" (also within "t/v") sets it. Unit tests on the fixtures with the "v".
- [x] The matches step shows "Postponed" / "Verschoben" next to the time of a postponed match, never the raw marker. Component specs.
- [x] Phone: each match takes two lines (date and time; home – guest with Select), no per-field labels, table semantics kept. Desktop unchanged.
- [x] `docs/ux-guidelines.md` names the matches step as an exception to "One filled button per view"; the e2e asserts one filled Select per match.
- [x] All matches stay listed; a match whose Planning Window has ended shows the short label with the long text as a tooltip (hover and keyboard focus; it also describes the label and the row's Select). The row stays selectable. Handler spec with a pinned clock.
- [x] e2e at 390 px asserts what the user sees (by role/name); axe passes. Only affected baselines generated and looked at; ux-reviewer run on the matches page at 1280 and 390 px.

## Comments

2026-12-20 (implementation):
- **Scraper:** one `timeCell` helper splits the time cell for `fetchMatches`, `extractClubId` and `fetchClubMeetings`: the time is the bare `HH:MM` everywhere (the old test kept "00:00 v" as a suffix on purpose; it now asserts the opposite). `Match.postponed?: boolean` is optional, like `venueNumber`: only `fetchMatches` sets it, and a required field would have touched about 12 hand-built `Match` mocks in `edit-handlers.spec.ts`/`opponent-handlers.spec.ts` (ticket 24's files). `extractClubId` now finds a "16:00 v" row by "16:00", which is what the picker posts.
- **Other markers in the fixtures:** `t` = home right exchanged ("Heimrecht getauscht", `team.html` 15.03.2027), and `t/v` (both; `team.html` 04.03.2027, `club-meetings.html` 07.09.2026). `t/v` counts as postponed. A lone `t` is dropped from the time and not shown: whether to label it needs a user decision. Also: most `team.html` rows say `00:00`, which probably means "time not set".
- **Phone layout (below 993 px, the old stacking breakpoint):** each row is a flex line, "date time [Postponed]" over "home – guest … Select". A zero-height `tr::after` forces the line break, and the dash is CSS content with empty alt text. Select sits on the teams' line because the date line has to fit the chip. The thead is visually hidden, and the cells keep their table roles (checked in the a11y tree). Names longer than the fixtures push Select to a third line. The page is about 1,490 px tall at 390 px (it was about 5,000).
- **Filled buttons:** `docs/ux-guidelines.md` lists the exception (rule and checklist item 1). `filledButtonNames` documents both exceptions, and the phone e2e asserts one filled Select per match. The app-ux-guidelines skill doesn't restate the rule, so it is unchanged.
- **Tests:** scraper specs, including "16:00 v" on `team-thun.html`; `matches.spec.ts` (label en/de, no label otherwise, no `data-label`, the button's name). e2e: phone at 390 (labels, two lines per row, Select on the teams' line, filled Selects, no horizontal scroll, axe, baseline), German at 360 (every row two lines), and desktop (column headers, axe, baseline). New baselines `scrape-matches-{phone,desktop}`; no existing one changed. arc42 03 names the markers.
- **ux-reviewer** (1280/390/360, en/de): fixed:
  - Select wrapped to a third line at 360 px (en) and 390 px (de). The phone button padding is now `--space-3`, and German `scrape_select` is "Wählen" (it matches the heading's "Wähle"; copy change).
  - Every button had the same accessible name: each is now "Select Thun – Port, Sa 12.12.2026" (visually hidden context after the visible text).
  - The dash spacing was uneven.
  Left open:
  - The `th` weight is 700 and every cell is secondary grey. Both come from the shared table/`surface-variant` styles; changing them changes desktop, which stays as is.
  - Questions: is a third line OK for long names? Should `00:00` show as blank or "–"? Should matches already played (before today) be hidden or greyed, keeping postponed ones?

2026-12-20 (scope addition: ended Planning Window):
- `handleScrapeMatchesGet` sets `planningWindowEnded` per row from the shared `planningWindowEnded(parseClickTtDateTime(date, time), today)`, where today comes from the `nowPlainDateTimeIso` seam. The handler spec pins the clock: at 20.12.2026 the five rows up to 09.11.2026 are flagged, and on 21.12.2026 23.11.2026 is flagged too (the last day counts as ended, as on the Organizer page). Every flagged row keeps its Select.
- UI: a new note column with the visually hidden header "Note"/"Hinweis". The cell shows a chip, "Too late" (en) / "Vorbei" (de, user's wording), whose long text "4-week window ended" / "4-Wochen-Fenster abgelaufen" is a BeerCSS tooltip. It is the vote tooltips' pattern: the chip has tabindex 0 so hover and keyboard focus both reveal it, and the tooltip is the `aria-describedby` of the chip and of the row's Select. On phone the chip takes a third line; its tooltip opens from the chip's start so it stays on screen.
- Copy: en started as "Over"; the ux-reviewer pointed out it reads as "the match was played" (07.12.2026 is played too but has no chip), so en is now "Too late".
- e2e: the chip is described by the long text (en and de). Focus shows the tooltip, and the Select is described by it. Every row keeps Select on the teams' line at 390 en and 360 de. At 1280 no row wraps in en or de. The warning depends on the date, so the screenshots hide it via `stylePath` (`e2e-tests/hide-clock-dependent.css`) and the baselines stay stable. Desktop: the date and time cells don't wrap, the note cell has no padding and Select has narrow padding (as on phone), so the six columns fit German at 1280 (the desktop baseline changed only by the narrower button).
- ux-reviewer round 2: fixed the tooltip clipping at the left edge on phone, the Postponed chip wrapping on desktop, and "Over". Nit not taken: the chip announces its tooltip twice when focused (content plus `aria-describedby`). The description is kept so a screen reader in browse mode gets the long text without focusing; it is the same as the availability-band tooltips. Not checked: tap-to-focus on iOS Safari, VoiceOver.

