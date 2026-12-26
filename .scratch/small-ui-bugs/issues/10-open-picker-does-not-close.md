# 10: An open date or time picker closes on Escape and on a click outside

Status: done

**What to build:** On the Organizer page, an open picker closes on Escape and on a click outside it, and at most one is open.

**Seen on:** Organizer page, Draft and Voting, 320 to 390 px. Two pickers can be open at once and cover the fields. Severity: medium. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** air-datepicker closes a picker only through its text field: when the field loses the focus, or on Escape while the field has the focus. A time-only picker does not listen for Escape at all. The app opens a picker from a separate button, and the focus stays on that button, so neither happens. Two pickers can be open for the same reason. A press inside the picker, such as picking a day, moves the focus into the field. From then on Escape works in a date picker, which is why the existing test passed. The width does not matter.

**Idea:** None yet.

**Blocked by:** None.

- [x] Escape closes an open picker and leaves the focus on or near its button.
- [x] A click outside closes it.
- [x] Opening one picker closes the other.

## Comments

### Fix (2026-12-27)

`initPickerClose` in `ui.js` listens once on `document` for all pickers.

- A second press on the button now closes the picker. Before, it did nothing.
- The picker's own field does not count as outside: the user can type there while the picker is open.
- After Escape the focus is on the button, or stays in the field when it was there.
- A touch that scrolls the page does not close the picker.
- If a dialog or a chip popup is open, Escape closes that one first.

Tests: `ui.spec.js` with the real air-datepicker, date and time, and one journey at 320 px in `date-picker.e2e.ts`.
- 2026-12-27, decided by the maintainer: the calendars of "From" and "To" also close when a day is picked, and the focus returns to the button. The picker of "Add one date" stays open, because the time is still to set.
