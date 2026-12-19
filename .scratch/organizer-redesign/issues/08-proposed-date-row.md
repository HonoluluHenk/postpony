# 08: Proposed Date row: actions, confirm and chips

**What to build:** Each Proposed Date tells the Organizer what they can do with it. "Hide" and "Delete" are text buttons, Confirm is the only filled button and works only where the Opponent Captain has accepted, and chips appear only when something is wrong or unknown.

**Blocked by:** 07.

**Status:** ready-for-agent

- [ ] "Hide" takes a date out of voting and becomes "Show"; a hidden date is dimmed and marked "Hidden". The existing votable toggle is used.
- [ ] "Delete" is a text button and keeps its confirmation.
- [ ] Confirm is enabled only for votable dates accepted by the Opponent Captain; server-side eligibility checks are unchanged.
- [ ] The reason Confirm is unavailable is stated once above the list, only while at least one date cannot be confirmed; the per-date reason paragraph is removed.
- [ ] Confirm is the only filled button on the Voting page.
- [ ] Each date shows whether the Opponent Captain has accepted it.
- [ ] Clash and Venue Occupancy chips render only for exceptions and for "not checked"; when both apply they stay distinct chips.
- [ ] E2E covers hide and show, delete with confirmation, confirm on an accepted date, no confirm on an unaccepted one, the single reason, and chips for a clear, an exceptional and an unchecked date.
- [ ] Component specs cover the row states.
