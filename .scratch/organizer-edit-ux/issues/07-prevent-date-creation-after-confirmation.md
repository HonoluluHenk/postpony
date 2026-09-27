# 07: Prevent date creation after confirmation

**What to build:** Treat Confirmed as closed to new Proposed Dates. The Organizer must reopen the Postponement to Voting before proposing another date.

**Blocked by:** None (can start independently of issue 01).

**Status:** done

- [x] A Confirmed edit page does not render the single-date Add form or the Proposed Dates Generator.
- [x] Direct single-date and generator submissions while Confirmed are rejected and leave the Postponement, its status, and its confirmed Proposed Date unchanged.
- [x] Reopening a Confirmed Postponement returns it to Voting, where both date-creation forms are available again.
- [x] E2E coverage verifies the creation controls are unavailable while Confirmed and available after reopening; handler/domain coverage verifies direct submissions cannot mutate a Confirmed Postponement.

## Comments

Confirmed Postponements now block new Proposed Dates until reopened; both creation forms return in Voting. Commits: `b83821a`, `9072055`, `45f5da4`.
