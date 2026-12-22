# ADR 0029: Venue Occupancy Limit

## Status

Accepted

## Context

Venue Occupancy already counts other home-club home Matches at a Proposed Date's
Venue within the shared two-hour buffer. It was informational only, while team
Clashes could auto-deselect a newly proposed date. Organizers now need a per-date
threshold for venue occupancy, and the behavior of repeat checks must be explicit
because an automatic deselection changes the shared `votable` flag.

## Decision

The Proposed Dates Generator offers **No limit** (the default) and limits 1–4 on
each weekday/time row. The selected limit is copied to every Proposed Date that
row generates; there is no venue-level default. The limit applies to the existing
Venue Occupancy count of other home-club home Matches at that Venue, not to the
Proposed Date itself.

On every successful organizer-side check, a date whose occupancy count is at or
above its limit is made non-votable. This applies both when proposing dates and
when refreshing the organizer's full check, including dates that already exist.
Below-limit checks never automatically restore votability; the organizer may
re-enable a date, but a later over-limit organizer-side check deselects it again.
An opponent-triggered home-side refresh may update Venue Occupancy but never
changes the organizer-controlled `votable` flag. Venue Occupancy Limit remains
distinct from a team-schedule Clash (ADR-0023).

## Rationale

Treating the selected count as a threshold keeps an over-capacity date out of both
teams' polls by default. Reapplying the threshold on organizer checks makes the
setting enforceable after the schedule changes, while leaving below-limit checks
alone avoids silently undoing organizer choices. Excluding the opponent-triggered
refresh preserves the captain permission boundary in ADR-0026.

## Consequences

- A successful organizer check can make a previously re-enabled date non-votable
  again; this is an intentional exception to the team-Clash refresh rule.
- A later below-limit result leaves the date non-votable until the organizer
  manually re-enables it.
- When Venue Occupancy is unavailable, the date remains unchecked and the limit
  does not auto-deselect it.
  - **Amended (2026-12-22, ADR-0035, change `schedule-check-times`):** a date
    that already has a count keeps it when a check cannot fetch a new one. The
    limit acts only on a count that the current check fetched.
- New dates created outside the weekly generator have no limit unless a later
  feature adds a limit control to that path.

## Alternatives considered

- **Keep Venue Occupancy informational only.** Rejected: the Organizer asked to
  mark and deselect dates when the selected threshold is reached.
- **Apply auto-deselection only to newly generated dates.** Rejected: a later
  schedule check must enforce a configured limit that has since been reached.
- **Allow opponent-triggered checks to change `votable`.** Rejected: a scoped
  opponent action must not alter the organizer-controlled poll switch.
