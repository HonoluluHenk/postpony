# 01: The page stays in place in WebKit when an Organizer hides a date

Status: done

**What to build:** When an Organizer hides or shows a Proposed Date far down the Organizer page, the page keeps its scroll position in WebKit too, as it does in Chromium and Firefox. Today it jumps to the top in WebKit, and the Organizer has to scroll back to the date.

**Seen on:** Organizer page in Playwright's WebKit (Linux, e2e container), 1024 × 600 px, five Proposed Dates, hiding the last one (2026-12-25). Not checked in Safari on a Mac or an iPhone.

**Reproduce:** Run the e2e test "should not scroll the page when hiding a date" (`e2e-tests/focus-management.e2e.ts`) in WebKit. It passes in Chromium and Firefox. CI runs Chromium only, so the suite does not show the fault.

**Cause:** Unknown. The htmx 4 migration did not cause it: the test fails the same way on `main` with htmx 1.9.12. Two places to look first, neither tested:

- The answer replaces the whole edit grid. The page may be shorter for a moment, and WebKit may not go back to the old scroll position.
- Focus after the swap: htmx restores it by id, else `initFocusManagement` (`src/public/assets/js/ui.js`) focuses a heading. Both ask the browser not to scroll.

**Blocked by:** None. The htmx 4 tickets (`.scratch/htmx-4/`) change how the page is swapped: reproduce it on htmx 4 before looking for the cause.

- [x] The cause is proved and written under *Comments*.
- [x] In WebKit, hiding and showing the last of five dates leaves the scroll position unchanged, and focus is on the date's show or hide button.
- [x] The other changes that replace the edit grid (for example deleting a date or adding a Player) are checked in WebKit for the same jump. The result is written under *Comments*.
- [x] Chromium and Firefox behave as before.
- [ ] The jump is checked once in Safari on a real iPhone or Mac, before or after the fix.

## Comments

- Found on 2026-12-25 while running the focus tests in WebKit by hand for `.scratch/htmx-4/issues/01-postpony-runs-on-htmx-4.md`.
- Three more tests fail in WebKit, on `main` too. They hold back the script or the header image. They are a separate ticket: `03-webkit-clicks-hang-while-page-loads.md`.
- Open question for triage: should the suite run this one test in WebKit? Without that, no gate protects the fix.
- 2026-12-26, cause proved: `.edit-grid` was a CSS size container (`container-type: inline-size`, for one `@container` rule of the generator). When a swap replaces content in a size container, WebKit loses the scroll position. A page with one container and two DOM calls (insert the new block, remove the old one) shows it; the same page without a container does not. Moving the container to an element around the grid did not help. Refuted: focus after the swap, scroll anchoring. A forced layout during the swap fixed WebKit, but moved the page in Firefox.
- Fix: no container. The generator row stacks by a media query at the same width (grid 599 px). `overflow-anchor: none`, which the Opponent Captain page had, now applies to both captain pages: without the container Chromium moved the page by 78 px.
- Measured in WebKit, Chromium and Firefox on a scrolled page, position unchanged: hide, show and delete a date, add a date, add a Player; on the Opponent Captain page accept a date and add a Player. The two sort tests of ticket 14 pass in WebKit too.
- Open: no real Safari was used. Decided by the maintainer on 2026-12-26: the suite stays on Chromium only, so no gate protects this in WebKit.
