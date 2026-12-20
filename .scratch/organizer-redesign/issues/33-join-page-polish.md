# 33: Join page polish

**What to build:** A follow-up of ticket 32 (see its `## Comments`, open points). The user accepted all four proposals. (1) One date format on the join page: the vote view's rows and summary use the Organizer page's date-row format (reuse its helper, don't copy), so head and rows read consistently (today: head "Th January 14 12:00 AM 2027", rows "We, Jan 20, 2027, 8:00 PM"); check en and de. (2) Pick/add error state: the radios no longer sit flush against the fieldset border (focus ring clear of the name); the error box doesn't touch the head and uses the app's alert style (rounded, no redundant icon); after the error, focus moves to the error or the first invalid control (not `<body>`); the radio group is marked invalid too (`aria-invalid` / `aria-describedby` to the error), not only the text field. (3) Vote view: intro, glossary and "Hint:" texts that fail the removal test of `docs/ux-guidelines.md` are removed or cut down; the summary table at 390 px no longer stacks to ~850 px (compact like ticket 28's matches rows, still a real table); the default venue chip isn't repeated on every week heading (show it once or only where it differs); German at 390 px: the cut-off vote tooltip fits and the "Set all" buttons don't wrap. (4) Pick/add with no players listed: the field label doesn't start with "Or".

**Blocked by:** None

**Status:** done

- [x] Vote view rows and summary use the Organizer date-row format through its existing helper (no copy); head and rows read consistently in en and de.
- [x] Error state: radios have inline padding inside the fieldset, the focus ring clears the name; the error box has space above it, the app's rounded alert style and no redundant icon.
- [x] After the error POST, focus is on the error or the first invalid control, not `<body>`; the radio group carries `aria-invalid` and `aria-describedby` pointing to the error.
- [x] Vote view: intro, glossary and "Hint:" texts pass the removal test (removed or cut down).
- [x] Vote summary at 390 px is compact (like ticket 28's matches rows) and still a real table.
- [x] The default venue chip shows once (or only where a week differs), not on every week heading.
- [x] de at 390 px: the vote tooltip fits on screen; the "Set all" buttons don't wrap.
- [x] Pick/add with no players listed: the field label doesn't start with "Or" (en/de).
- [x] Unit specs for each; e2e as the user / screen reader sees it (by role/name; focus after the error; `aria-invalid` on the group); axe passes.
- [x] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (pick/add incl. error state and empty roster, vote; 1280 and 390 px; en and de).

## Comments

2026-12-20 (implementation):
- **Date format:** `renderVoteStep` builds each row's `display` with the Organizer's `datePartsLine` (imported, not copied), so the legends and the summary read "Th January 14 8:00 PM 2027" / "Do 14. Januar 20:00 2027", like the head. The Opponent Captain page still uses `formatProposedDateDisplay`. It is out of scope here.
- **Error state:** the error box has no icon, `margin-block: --space-4` (`#join-error`), and the app's alert style. A new rule in `style.css` rounds every `.error.padding[role=alert]` box to the control radius. `ErrorContainer` dropped its icon too, so the page alert and the join alert match. `scrape-step-error.tsx` still has the icon; it belongs to ticket 34's area, so I left it. `.radio-group` gets inline padding (`--space-3`), and its radios get a 12 px gap to the name: BeerCSS's focus halo spread 4 px into the old gap. After the error, `autofocus` goes to the first player radio, or to the name field when no players are listed. The fieldset gets `aria-invalid`, `aria-describedby="join-error"` and `.invalid`; after the review, `.radio-group.invalid` also gets a red border.
- **Removal test:** I removed `vote_intro` (intro + glossary) and `vote_calendar_hint` entirely. The tooltips already explain the choices, and the export button names itself. The "Set all" legend lost its colon (en/de).
- **Summary:** `VoteTally` dropped `data-label`, so the shared stacking rule no longer applies, and it is a plain 4-column table at every width. Below 600 px: tighter padding and `text-wrap: balance`, so the date breaks between day and time. At 390 px it is about 370 px tall for 4 dates; it used to be about 850 px for 2.
- **Venue chip:** a same-venue week shows its chip the first time, wherever the venue differs from the week before, and whenever it carries an occupancy clause (an exception). `.week-range` has `margin-inline-start: auto`, so the range stays in one place whether a chip follows or not.
- **de 390:** the Set-all buttons lost BeerCSS's margin and now sit on one line. Below 600 px the vote and Set-all tooltips open from the card's start, above its legend, instead of centring on the option.
- **Empty roster:** new key `join_your_name`, "Your name" / "Dein Name". e2e can't reach this state: both fixture teams come with players, and the Organizer page can't remove players. Unit specs cover it, and the page object's `playerNameInput` accepts both labels.
- **Tests:** `join-handlers.spec.ts`, `vote-view.spec.tsx`, `vote-tally.spec.tsx`, `build-app.spec.ts` (alert without icon). In e2e, the error test asserts focus on the first radio, `aria-invalid` and the group's accessible description. A new phone/de test covers the date format, venue once, Set all on one line, the tooltip on screen, and the compact real table; it also runs axe. I updated the existing e2e date expectations. I regenerated and checked only the `join` baseline: the radios moved by the padding. The regeneration also changed `edit-with-votes` (its old baseline shows June 2026 dates, so it is older drift that still passes the tolerance). I reverted that change.
- **ux-reviewer** (pick/add incl. error, vote; 1280/390; en/de): every acceptance point passes, axe and Slop Cop come out clean, and it could not reach the empty roster (see above). Fixed after the review: the week range jumped between weeks with and without a chip; the summary date broke inside the time; the invalid name list wasn't red; the Set-all tooltip overlapped its legend on phone. Left open:
  - On phone every tooltip opens at the card's start, so the "No" tooltip sits far from "No". It is fully on screen and doesn't cover the date.
  - *Pre-existing:* at 1280 a focused option's tooltip covers the date legend.
  - *Pre-existing:* the summary's `h3` and its visually hidden `<caption>` repeat each other.
  - *Pre-existing:* the summary shows counts but no vote dots (Signature rule).
