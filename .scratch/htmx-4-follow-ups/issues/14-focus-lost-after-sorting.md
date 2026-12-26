# 14: Focus stays on the sort option after sorting

Status: done

**What to build:** A keyboard user who changes the sort order of the dates keeps the focus on the chosen sort option after the list has loaded. They can go on with the arrow keys. Today the focus goes away:

- On the Opponent Captain page it drops to `body`, so the next Tab starts at the top of the page.
- On the Organizer page it jumps to the "Proposed dates" heading.

This breaks an existing promise: "After a partial page update, keyboard focus SHALL stay on the control the user activated when it still exists" (`openspec/specs/ui-conventions/spec.md`, *Focus stays on or near the control used*).

**Cause (from the code and the UX review, no fix tested):** After a swap htmx puts the focus back on the element with the same `id`. The sort options (`src/routes/partials/sort-control.tsx`) have no `id`. On the Organizer page `initFocusManagement` (`src/public/assets/js/ui.js`) then focuses the heading. Its list of regions does not include `#opponent-view`, so on the Opponent Captain page nothing takes the focus.

**Proposed fix:** give each sort option a stable, unique `id`. Add script only if a test stays red without it.

**Blocked by:** None.

- [ ] On the Organizer page and on the Opponent Captain page, focus is on the chosen sort option after the new order has loaded, and the page has not scrolled.
- [x] The next arrow key changes the order again.
- [x] After a failed sort, focus still goes back to the option whose order the list shows (`10-failed-link-says-nothing.md`).
- [x] One e2e test per captain page sorts by keyboard. Each fails without the fix. Model: `e2e-tests/focus-management.e2e.ts`.
- [x] Checked once by hand in Firefox and WebKit. The result is written under *Comments*.

## Comments

- Found on 2026-12-26 in the UX review of `10-failed-link-says-nothing.md`. It is older than that ticket.
- Not part of this ticket: in Playwright's WebKit a sort option shows no focus ring. Look at it in real Safari first.
- 2026-12-26, implemented. Each sort option has an `id` (`sort-date`, `sort-availability`). No script was needed. No `id` occurs twice on either captain page with two dates in Voting.
- Checked with Playwright on the host, each new test 20 times. Chromium and Firefox: all pass. WebKit: focus, selection, list and the next arrow key are right, but the page scrolls (next point). The two sort tests of ticket 10 (failed sort) also pass in Firefox and WebKit. No real Safari was used.
- The first box stays open because of WebKit: there the page scrolls during the swap, to the top on the Organizer page (from 233 px) and to 51 px on the Opponent Captain page (from 721 px). It is older than this ticket: it happens before htmx sets the focus, also without the `id`s, and the existing test "should not scroll the page when hiding a date" fails in WebKit too. Chromium and Firefox do not scroll.
- Open, older than this ticket: of two quick arrow presses the last one can get lost. Each option has its own request queue. When the first answer arrives first, its swap removes the target of the second request, and htmx drops the second answer. The list, the URL and the selection then show the first choice. The focus is on the last one; before this ticket it was lost or on the heading. Measured in Chromium, Firefox and WebKit on both pages. `hx-sync="closest .sort-control:replace"` on the options made all four agree on the last choice in all three browsers, whichever answer came first. It is not part of this change and has no test yet.
- 2026-12-26, the lost quick arrow press is fixed too, on the maintainer's request: `hx-sync="closest .sort-control:replace"` on both options. A newer choice replaces the one still loading. Two e2e tests, one per captain page (`e2e-tests/interaction-timing.e2e.ts`, "the last one wins"), failed without it.
