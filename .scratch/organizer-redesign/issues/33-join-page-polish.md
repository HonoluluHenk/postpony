# 33: Join page polish

**What to build:** A follow-up of ticket 32 (see its `## Comments`, open points). The user accepted all four proposals. (1) One date format on the join page: the vote view's rows and summary use the Organizer page's date-row format (reuse its helper, don't copy), so head and rows read consistently (today: head "Th January 14 12:00 AM 2027", rows "We, Jan 20, 2027, 8:00 PM"); check en and de. (2) Pick/add error state: the radios no longer sit flush against the fieldset border (focus ring clear of the name); the error box doesn't touch the head and uses the app's alert style (rounded, no redundant icon); after the error, focus moves to the error or the first invalid control (not `<body>`); the radio group is marked invalid too (`aria-invalid` / `aria-describedby` to the error), not only the text field. (3) Vote view: intro, glossary and "Hint:" texts that fail the removal test of `docs/ux-guidelines.md` are removed or cut down; the summary table at 390 px no longer stacks to ~850 px (compact like ticket 28's matches rows, still a real table); the default venue chip isn't repeated on every week heading (show it once or only where it differs); German at 390 px: the cut-off vote tooltip fits and the "Set all" buttons don't wrap. (4) Pick/add with no players listed: the field label doesn't start with "Or".

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Vote view rows and summary use the Organizer date-row format through its existing helper (no copy); head and rows read consistently in en and de.
- [ ] Error state: radios have inline padding inside the fieldset, the focus ring clears the name; the error box has space above it, the app's rounded alert style and no redundant icon.
- [ ] After the error POST, focus is on the error or the first invalid control, not `<body>`; the radio group carries `aria-invalid` and `aria-describedby` pointing to the error.
- [ ] Vote view: intro, glossary and "Hint:" texts pass the removal test (removed or cut down).
- [ ] Vote summary at 390 px is compact (like ticket 28's matches rows) and still a real table.
- [ ] The default venue chip shows once (or only where a week differs), not on every week heading.
- [ ] de at 390 px: the vote tooltip fits on screen; the "Set all" buttons don't wrap.
- [ ] Pick/add with no players listed: the field label doesn't start with "Or" (en/de).
- [ ] Unit specs for each; e2e as the user / screen reader sees it (by role/name; focus after the error; `aria-invalid` on the group); axe passes.
- [ ] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (pick/add incl. error state and empty roster, vote; 1280 and 390 px; en and de).
