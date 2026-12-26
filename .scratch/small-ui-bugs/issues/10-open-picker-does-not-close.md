# 10: An open date or time picker closes on Escape and on a click outside

Status: needs-triage

**What to build:** On the Organizer page, an open picker closes on Escape and on a click outside it, and at most one is open.

**Seen on:** Organizer page, Draft and Voting, 320 to 390 px. Two pickers can be open at once and cover the fields. Severity: medium. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** Not looked into. `e2e-tests/date-picker.e2e.ts` presses Escape after picking a day, and the picker is closed there. So check first when it stays open.

**Idea:** None yet.

**Blocked by:** None.

- [ ] Escape closes an open picker and leaves the focus on or near its button.
- [ ] A click outside closes it.
- [ ] Opening one picker closes the other.

## Comments
