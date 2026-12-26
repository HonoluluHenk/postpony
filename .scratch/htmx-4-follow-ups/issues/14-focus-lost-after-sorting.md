# 14: Focus stays on the sort option after sorting

Status: ready-for-agent

**What to build:** A keyboard user who changes the sort order of the dates keeps the focus on the chosen sort option after the list has loaded. They can go on with the arrow keys. Today the focus goes away:

- On the Opponent Captain page it drops to `body`, so the next Tab starts at the top of the page.
- On the Organizer page it jumps to the "Proposed dates" heading.

This breaks an existing promise: "After a partial page update, keyboard focus SHALL stay on the control the user activated when it still exists" (`openspec/specs/ui-conventions/spec.md`, *Focus stays on or near the control used*).

**Cause (from the code and the UX review, no fix tested):** After a swap htmx puts the focus back on the element with the same `id`. The sort options (`src/routes/partials/sort-control.tsx`) have no `id`. On the Organizer page `initFocusManagement` (`src/public/assets/js/ui.js`) then focuses the heading. Its list of regions does not include `#opponent-view`, so on the Opponent Captain page nothing takes the focus.

**Proposed fix:** give each sort option a stable, unique `id`. Add script only if a test stays red without it.

**Blocked by:** None.

- [ ] On the Organizer page and on the Opponent Captain page, focus is on the chosen sort option after the new order has loaded, and the page has not scrolled.
- [ ] The next arrow key changes the order again.
- [ ] After a failed sort, focus still goes back to the option whose order the list shows (`10-failed-link-says-nothing.md`).
- [ ] One e2e test per captain page sorts by keyboard. Each fails without the fix. Model: `e2e-tests/focus-management.e2e.ts`.
- [ ] Checked once by hand in Firefox and WebKit. The result is written under *Comments*.

## Comments

- Found on 2026-12-26 in the UX review of `10-failed-link-says-nothing.md`. It is older than that ticket.
- Not part of this ticket: in Playwright's WebKit a sort option shows no focus ring. Look at it in real Safari first.
