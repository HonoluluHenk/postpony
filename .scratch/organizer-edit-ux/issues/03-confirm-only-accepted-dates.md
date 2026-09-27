# 03: Offer confirmation only for eligible Proposed Dates

**What to build:** Make it clear which Proposed Dates the Organizer can confirm, and prevent premature confirmation attempts.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] An active Confirm Date action is available only when a Proposed Date is votable, accepted by the Opponent Captain, and the Postponement is not already confirmed.
- [x] If confirmation is shown but unavailable, the interface explains the unmet requirement.
- [x] Server-side eligibility checks remain in place and an ineligible direct request leaves the Postponement unchanged with a clear announcement.
- [x] E2E coverage verifies that an unaccepted Proposed Date cannot be confirmed and an accepted, votable date can be confirmed.

## Comments

Commits: `0e34fd0`, `61c5497`, `23b3ea4` — Confirmation is unavailable until the Opponent Captain accepts a Proposed Date that remains open for voting; ineligible server requests leave the Postponement unchanged and announce why.
