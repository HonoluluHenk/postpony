# 06: The page stays in place in WebKit when an Organizer hides a date

Status: needs-triage

**What to build:** When an Organizer hides or shows a Proposed Date far down the Organizer page, the page keeps its scroll position in WebKit too, as it does in Chromium and Firefox. Today it jumps to the top in WebKit, and the Organizer has to scroll back to the date.

**Seen on:** Organizer page in Playwright's WebKit (Linux, e2e container), 1024 × 600 px, five Proposed Dates, hiding the last one (2026-12-25). Not checked in Safari on a Mac or an iPhone.

**Reproduce:** Run the e2e test "should not scroll the page when hiding a date" (`e2e-tests/focus-management.e2e.ts`) in WebKit. It passes in Chromium and Firefox. CI runs Chromium only, so the suite does not show the fault.

**Cause:** Unknown. The htmx 4 migration did not cause it: the test fails the same way on `main` with htmx 1.9.12. Two places to look first, neither tested:

- The answer replaces the whole edit grid. The page may be shorter for a moment, and WebKit may not go back to the old scroll position.
- Focus after the swap: htmx restores it by id, else `initFocusManagement` (`src/public/assets/js/ui.js`) focuses a heading. Both ask the browser not to scroll.

**Blocked by:** None. The htmx 4 tickets (`.scratch/htmx-4/`) change how the page is swapped: reproduce it on htmx 4 before looking for the cause.

- [ ] The cause is proved and written under *Comments*.
- [ ] In WebKit, hiding and showing the last of five dates leaves the scroll position unchanged, and focus is on the date's show or hide button.
- [ ] The other changes that replace the edit grid (for example deleting a date or adding a Player) are checked in WebKit for the same jump. The result is written under *Comments*.
- [ ] Chromium and Firefox behave as before.
- [ ] The jump is checked once in Safari on a real iPhone or Mac, before or after the fix.

## Comments

- Found on 2026-12-25 while running the focus tests in WebKit by hand for `.scratch/htmx-4/issues/01-postpony-runs-on-htmx-4.md`.
- Three more tests fail in WebKit, on `main` too. They hold back the script or the header image. They are not part of this ticket, and nobody has looked for their cause.
- Open question for triage: should the suite run this one test in WebKit? Without that, no gate protects the fix.
