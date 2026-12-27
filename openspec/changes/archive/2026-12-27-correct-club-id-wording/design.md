# Design

## Context

See proposal.md. Match creation stores the id that `fetchClubId` reads from the Match's row; `schedule-check.ts` fetches that club's schedule with it, and skips the fetch for `DEFAULT_CLUB_ID`.

## Decisions

- **The default means "unknown"**, not "the one club": that is how `homeClubSeason` reads it.
- **Glossary:** "Club" becomes a club on click-tt.ch. "Home club" was already used by Venue, Venue Occupancy and Schedule Check; it is now defined there.
- **No new tests:** the scenarios are covered by `match-post.spec.ts` and `schedule-check.spec.ts`.
- No decision here needs an ADR.

### UI text

None added or changed.
