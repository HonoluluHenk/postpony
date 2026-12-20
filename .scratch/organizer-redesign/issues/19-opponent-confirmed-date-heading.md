# 19: Opponent page leads with the confirmed date

**What to build:** The user's decision after ticket 18. On a Confirmed Postponement the Opponent Captain page leads with the result, as the Organizer page does in Confirmed (ticket 10): the confirmed date is the page `h1`, the match-up the line beneath. The rest of the Opponent page layout stays (its full redesign is a later phase).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] On a Confirmed Postponement the Opponent Captain page shows the confirmed date as its `h1`, in the Organizer's head format (`datePartsLine`), with the match-up on the line beneath. Reuses the Organizer's head pattern/styles where they fit.
- [ ] Voting and Draft Opponent pages unchanged; the rest of the Confirmed Opponent page unchanged.
- [ ] Exactly one `h1`, no skipped heading levels; axe passes.
- [ ] Component spec for the Confirmed branch (and its fallback).
- [ ] E2E: the Opponent page in Confirmed shows the confirmed date as the h1 (by role/name). Only the affected baselines are regenerated.
