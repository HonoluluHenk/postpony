# ADR 0035: Check Times Replace the Stale Mark

## Status

Accepted (2026-12-22)

## Context

A Postponement carried one mark, `clashDataStale`: set when a team schedule
could not be fetched, cleared by the next successful check. It answered "did the
last attempt fail", a question that came up once in half a year (measured
2026-12-22). It did not answer the question a captain has on every visit: how
old is this data. A check from four weeks ago looked the same as one from today,
although click-tt schedules change after a check.

Venue Occupancy had no mark at all. When only the home club's schedule could not
be fetched, the Organizer's check removed the previous counts, the Opponent
Captain's home-side check kept them, and neither said so.

## Decision

A Postponement records a **Check Time** for each source of a schedule check: the
home team's schedule, the away team's schedule, and the home club's schedule. A
Check Time is set when its source is fetched successfully. `clashDataStale` is
removed.

A failed fetch keeps the data and the Check Time of its source. Team schedules
already worked this way; Venue Occupancy now does too, on both captains' checks.

A failed check is reported once, in the response to the request that ran it.
Nothing remembers that an attempt failed.

A Venue Occupancy Limit makes a date non-votable only on a count that the
current check fetched. A count kept from an earlier check changes nothing. This
amends ADR-0029.

The app shows the Check Time and does nothing else with it: no warning above
some age, no automatic re-check.

An existing Postponement gets its creation time as the Check Time of every
source it holds data from.

## Rationale

Age is the common case and failure the rare one, so the stored fact is the one
that matters on every visit. Old data is better than no data, hence the kept
count; but a count the check could not confirm must not undo a choice the
Organizer made by hand. One time per source stays true after the Opponent
Captain's own-side check (ADR-0026), which fetches one team's schedule only.

## Consequences

- After a reload nothing says that the last attempt failed. A date without data
  still shows "not checked", and the Check Time has not moved.
- An existing Postponement looks older than it is: its real check happened at
  or after its creation.
- The ADR-0029 consequence "when Venue Occupancy is unavailable, the date
  remains unchecked" now holds only for a date that never had a count.
- Every successful check changes the Postponement itself, not only its Proposed
  Dates.

## Alternatives considered

- **Keep the mark and add a second one for Venue Occupancy.** Rejected: two
  marks for a failure that happens twice a year, and still no answer to how old
  the data is.
- **One time for the whole check.** Rejected: it stands still after an Opponent
  Captain's successful own-side check and after a check where only the home
  club's schedule failed.
- **Remove the count when its fetch fails.** Rejected by the maintainer: old
  data is probably better than no data.
- **Re-check automatically when a captain opens the page.** Rejected: three
  click-tt requests and up to ten seconds on a page load, on a host that
  filters automated traffic.
- **Retry a failed fetch.** Rejected at this failure rate: the manual re-check
  is the retry.
