## Purpose

Clash-check detects whether a Proposed Date collides with the two teams' schedules or with home-club Venue usage: a Clash is another scheduled Match of the home or guest team whose start falls inside the date range plus a two-hour buffer, and Venue Occupancy counts the home club's home Matches booked at the referenced Venue in the same window. Team Clashes and Venue Occupancy remain distinct signals; a per-date Venue Occupancy Limit can auto-deselect on organizer-side checks. The capability also defines how the results are shown to each role.

## Requirements

### Requirement: Clash window

A Clash SHALL be any scheduled Match of the home or guest team whose start falls within a Proposed Date's `dateTimeRange` extended by `CLASH_BUFFER_HOURS` (2 hours) on either side; the same extended window SHALL be used for Venue Occupancy so both signals share the same edges. A Match with no parsable date SHALL be skipped.

#### Scenario: Clash inside the buffer

- **WHEN** a scheduled Match starts within [proposedStart − 2h, proposedEnd + 2h]
- **THEN** it is reported as a Clash for the affected team

#### Scenario: Outside the window

- **WHEN** a scheduled Match with a time starts outside the extended window
- **THEN** it is not a Clash

### Requirement: A Match without a time is a possible Clash all day

A scheduled Match that click-tt shows without a time (time not set yet) SHALL count as a Clash for every Proposed Date whose `dateTimeRange` touches that Match's day, whatever the time of day, without the two-hour buffer: its start is unknown, so the date MUST NOT read as checked and clear. Venue Occupancy SHALL apply the same rule to home Matches without a time.

#### Scenario: Untimed Match on the same day

- **WHEN** a team has a Match without a time on the day of a Proposed Date at 8:00 PM
- **THEN** that Match is reported as a Clash for the team

#### Scenario: Untimed Match on another day

- **WHEN** a team's Match without a time lies on the day before a Proposed Date at 00:30
- **THEN** it is not a Clash, although a timed Match two hours earlier would be

#### Scenario: Untimed home Match counts towards Venue Occupancy

- **WHEN** the home club has a home Match without a time at the Proposed Date's Venue on the same day
- **THEN** the Venue Occupancy count includes it

### Requirement: Clash attribution

Each Clash SHALL be attributed to the affected team (home or away) and SHALL carry the opponent's name and the Match's start. The postponed Match itself SHALL be excluded — the Match being rescheduled is never a Clash. A Postponement without team identities SHALL have no clash data.

#### Scenario: Clash on the proposed date

- **WHEN** a team has another Match inside the window on the Proposed Date
- **THEN** the date's clash lines show that Match, attributed to that team, with the opponent and start time

#### Scenario: The postponed match itself is excluded

- **WHEN** the schedule check considers the Match being postponed
- **THEN** it is not reported as a Clash on any date

#### Scenario: No identities, no clashes

- **WHEN** a Postponement has no team identities
- **THEN** no clash data exists for any Proposed Date

### Requirement: Auto-deselect on clash

A newly proposed date that has a team-schedule Clash SHALL be auto-deselected: its `votable` flag is set to false (ADR-0023), which the Organizer can reverse by showing the date again. This rule SHALL apply only to team-schedule Clashes, a Match without a time on the same day included; Venue Occupancy Limit SHALL follow its separate threshold rule.

#### Scenario: New date clashes

- **WHEN** an Organizer proposes a date and the check finds a Clash
- **THEN** the date is created non-votable
- **AND** the Organizer can make it votable again with "Show"

#### Scenario: Venue occupancy does not deselect without a limit

- **WHEN** Venue Occupancy finds the Venue busy on a date without a limit
- **THEN** the date stays votable

### Requirement: Venue Occupancy

Venue Occupancy SHALL be the count of the home club's home Matches scheduled at the Proposed Date's Venue whose start falls within the date's extended window. The postponed Match itself SHALL be excluded, and Matches without a venue number SHALL NOT be counted. Without a Venue Occupancy Limit it SHALL be informational only and SHALL NOT auto-deselect.

#### Scenario: Venue busy without a limit

- **WHEN** the home club has home Matches at the date's Venue inside the window and no limit is set
- **THEN** the occupancy count reflects them, excluding the postponed Match
- **AND** votability is unchanged

#### Scenario: No venue number

- **WHEN** a candidate Match has no venue number
- **THEN** it is not counted in Venue Occupancy

### Requirement: Venue Occupancy Limit

A Proposed Date MAY have a Venue Occupancy Limit from 1 through 4; absence SHALL mean no limit and SHALL be the default. The limit SHALL compare against the count of other Matches in Venue Occupancy (the postponed Match is excluded). A weekday row's selected limit SHALL be copied to every Proposed Date generated from that row; there SHALL be no venue-level default.

#### Scenario: Limit copied from the generator row

- **WHEN** the Organizer generates dates from a weekday row with a limit of 2
- **THEN** each generated Proposed Date carries the limit 2

#### Scenario: No limit by default

- **WHEN** a Proposed Date is created without choosing a limit
- **THEN** it has no Venue Occupancy Limit

### Requirement: Reaching the limit makes a date non-votable

On every successful organizer-side check, a Proposed Date whose Venue Occupancy count, fetched by that check, is greater than or equal to its limit SHALL be made non-votable, on proposal checks and on Organizer refreshes alike. A count kept from an earlier check SHALL NOT change votability. A later below-limit count SHALL NOT restore votability. An opponent-triggered refresh MAY update Venue Occupancy but SHALL NOT change the `votable` flag. Missing Venue Occupancy SHALL NOT be treated as zero.

#### Scenario: Occupancy reaches the limit

- **WHEN** a Proposed Date has a limit of 2 and an organizer-side check finds a Venue Occupancy count of 2
- **THEN** the Proposed Date is made non-votable

#### Scenario: Organizer re-checks an over-limit date

- **WHEN** an organizer-side check again finds occupancy at or above the limit
- **THEN** the Proposed Date is made non-votable again, even if the Organizer previously showed it again

#### Scenario: Occupancy falls below the limit

- **WHEN** a previously auto-deselected date later has an occupancy count below its limit
- **THEN** it remains non-votable until the Organizer shows it again

#### Scenario: Opponent refresh finds an over-limit count

- **WHEN** an opponent-triggered home-side refresh finds occupancy at or above the limit
- **THEN** the Venue Occupancy snapshot is refreshed
- **AND** the organizer-controlled `votable` flag is unchanged

#### Scenario: Kept count at the limit

- **WHEN** a Proposed Date has a limit of 2 and a count of 2 from an earlier check, the Organizer has shown it again, and an organizer-side check cannot fetch the home club's schedule
- **THEN** the date keeps its count of 2
- **AND** it stays votable

#### Scenario: Occupancy is unavailable

- **WHEN** a check has no Venue Occupancy result for a Proposed Date that never had a count
- **THEN** the count remains unchecked
- **AND** the missing count is not treated as zero or used to change votability

### Requirement: Checks happen at proposal and on refresh

Clashes and Venue Occupancy SHALL be computed when dates are proposed and again on a manual refresh (the Organizer on the Organizer page, the Opponent Captain for their own side on the opponent page). A refresh SHALL be neither offered nor run on a `Confirmed` Postponement: the server SHALL refuse it before fetching any schedule.

#### Scenario: Initial check on propose

- **WHEN** the Organizer proposes dates
- **THEN** each date gets its clash and venue-occupancy snapshot from the scrape

#### Scenario: Manual refresh

- **WHEN** a captain triggers a schedule re-check on existing dates
- **THEN** the checked dates' snapshots are refreshed

#### Scenario: Refresh on a Confirmed Postponement

- **WHEN** a stale tab triggers a schedule re-check on a Confirmed Postponement
- **THEN** the request is refused, no schedule is fetched and no date changes

### Requirement: Transient failure never blocks saving

A schedule check that fails transiently SHALL NOT block saving: the Proposed Dates keep the clash data they had, a date that had none stays not checked, and no Check Time moves. A team schedule that click-tt does not deliver within the time limit SHALL count as such a transient failure.

#### Scenario: Failed refresh still saves

- **WHEN** a manual refresh fails transiently
- **THEN** the dates keep their last valid clash data
- **AND** every Check Time is what it was before

#### Scenario: Team schedule does not arrive in time

- **WHEN** the Organizer proposes dates and click-tt does not deliver a team's schedule within the time limit
- **THEN** the check is abandoned at the limit and the Proposed Dates are saved without fresh clash data
- **AND** the new dates show "Schedule not checked"

#### Scenario: Home club schedule does not arrive in time

- **WHEN** both team schedules arrive but click-tt does not deliver the home club's schedule within the time limit
- **THEN** the Clashes are computed and saved as for a successful check
- **AND** the dates keep the Venue Occupancy counts they had, and a date that had none has no Venue Occupancy result

### Requirement: The team schedule result is one chip

Each Proposed Date row on the Organizer page and on the opponent page SHALL show the team schedule result of both teams as one chip: the number of Clashes ("1 clash", "3 clashes") when either team has one; "No other matches" when both teams were checked and neither has a Clash (ADR-0030, dated note); "Schedule not checked" otherwise. The vote page SHALL show no Clash chips.

#### Scenario: Checked and clear

- **WHEN** both teams' schedules were checked for a date and neither team has a Clash
- **THEN** the row shows one neutral "No other matches" chip and no Clash chip

#### Scenario: A Clash replaces the all-clear chip

- **WHEN** the home team has two Clashes on a date and the guest team has one
- **THEN** the row shows one error chip "3 clashes" and no "No other matches" chip

#### Scenario: One Clash

- **WHEN** only one team has a Clash on a date, and only one
- **THEN** the row shows one error chip "1 clash"

#### Scenario: Clash with a Match without a time

- **WHEN** the only clashing Match of a date has no time
- **THEN** it counts like any other Clash and the row shows "1 clash"

#### Scenario: Never checked

- **WHEN** a date has no team schedule result, also after a failed check
- **THEN** the row shows "Schedule not checked"

#### Scenario: Only one team checked, no Clash

- **WHEN** one team's schedule was checked for a date without a Clash and the other team's was never checked
- **THEN** the row shows "Schedule not checked" and not "No other matches"

#### Scenario: Only one team checked, with a Clash

- **WHEN** one team has a Clash on a date and the other team was never checked
- **THEN** the row shows "1 clash"

### Requirement: Venue Occupancy is shown only as an exception

The Organizer page SHALL show a Venue Occupancy chip only when the count is at or above the date's Venue Occupancy Limit, as an error chip stating the count, or when Venue Occupancy was not checked ("Venue occupancy not checked", plain text where no next step exists). A count below the limit, or without a limit, SHALL show no chip on the Organizer page; there SHALL be no all-clear chip for Venue Occupancy. Clash and Venue Occupancy SHALL stay distinct chips when both apply.

#### Scenario: Busy Venue below the limit

- **WHEN** a date's Venue has other home Matches but the count is below the limit, or no limit is set
- **THEN** the Organizer's row shows no Venue Occupancy chip

#### Scenario: At the limit

- **WHEN** a date's Venue Occupancy count of 2 reaches its limit
- **THEN** the row shows the error chip "Venue limit reached: 2 matches"

#### Scenario: Venue Occupancy not checked

- **WHEN** a date has no Venue Occupancy result
- **THEN** the row shows "Venue occupancy not checked"

### Requirement: The Venue Occupancy chip lists the occupying Matches

On the Organizer page the popup of the at-limit Venue Occupancy chip SHALL list each occupying Match from the stored snapshot, without a new scrape: its local start time, the home club's team and the opponent ("8:15 PM Thun II vs Port"), or "…, time not set" for a Match without a time. It SHALL also state the date's Venue Occupancy Limit ("Your venue occupancy limit: 2"). A snapshot stored before the home team was recorded SHALL still render, with the time and opponent only.

#### Scenario: Opening the list

- **WHEN** the Organizer activates the at-limit chip with the keyboard
- **THEN** a popup lists the occupying Matches, one per line, each naming the home club's team and the opponent
- **AND** it states the limit

#### Scenario: Older snapshot

- **WHEN** a stored snapshot has no home team for a Match
- **THEN** its line shows the time and the opponent only

### Requirement: A schedule check records its Check Times

The system SHALL record a Check Time for each source a schedule check fetches successfully: the home team's schedule, the away team's schedule and the home club's schedule. A source that was not fetched, or whose fetch failed, SHALL keep the Check Time it had. A source that was never fetched SHALL have none.

#### Scenario: Organizer's check fetches everything

- **WHEN** an organizer-side check fetches both team schedules and the home club's schedule
- **THEN** all three Check Times are the time of that check

#### Scenario: Opponent Captain's check on the away side

- **WHEN** the Opponent Captain's team is the away side and their re-check succeeds
- **THEN** the away team's Check Time is the time of that re-check
- **AND** the home team's and the home club's Check Times are what they were before

#### Scenario: Opponent Captain's check on the home side

- **WHEN** the Opponent Captain's team is the home side and their re-check fetches the team's schedule and the home club's schedule
- **THEN** the home team's and the home club's Check Times are the time of that re-check
- **AND** the away team's Check Time is what it was before

#### Scenario: Only the home club's schedule fails

- **WHEN** an organizer-side check fetches both team schedules but not the home club's schedule
- **THEN** both team Check Times are the time of that check
- **AND** the home club's Check Time is what it was before

### Requirement: A failed fetch of the home club's schedule keeps the previous counts

When a schedule check cannot fetch the home club's schedule, every Proposed Date SHALL keep the Venue Occupancy count it had, on the Organizer's check and on the Opponent Captain's home-side re-check alike. A Proposed Date that had no count SHALL stay not checked.

#### Scenario: Organizer's re-check keeps the count

- **WHEN** a Proposed Date has a Venue Occupancy count of 1 and the Organizer's re-check cannot fetch the home club's schedule
- **THEN** the date still has a count of 1 with the same occupying Matches

#### Scenario: A date added during the failure

- **WHEN** the Organizer adds a Proposed Date and the check cannot fetch the home club's schedule
- **THEN** the new date shows "Venue occupancy not checked"
- **AND** the earlier dates keep their counts

#### Scenario: The next successful check replaces the count

- **WHEN** a later check fetches the home club's schedule
- **THEN** every date gets its count from that check

### Requirement: A failed schedule check is reported once

The partial update that answers a request whose schedule check failed, for whatever reason, SHALL say so in an alert. A match without team identities has nothing to check, so adding dates to it SHALL report no failure. The system SHALL NOT remember that an attempt failed (ADR-0035): a later page load SHALL show no such notice.

#### Scenario: Failed check while adding dates

- **WHEN** the Organizer adds dates and the team schedules cannot be fetched
- **THEN** the dates are saved and the response says 'Schedule check failed. Try again with "Refresh schedule check".'

#### Scenario: Unexpected error while adding dates

- **WHEN** the Organizer adds dates and the check ends in an error other than a failed fetch
- **THEN** the dates are saved and the response shows the same alert

#### Scenario: Match without team identities

- **WHEN** the Organizer adds dates to a match without team identities
- **THEN** the dates are saved and no alert is shown

#### Scenario: After a reload

- **WHEN** the Organizer reloads the page after a failed check
- **THEN** no notice about the failed check is shown
- **AND** the dates saved without clash data show "Schedule not checked"

#### Scenario: Adding dates without a partial update

- **WHEN** the Organizer adds dates through a full page request and the team schedules cannot be fetched
- **THEN** the dates are saved and the page the browser is sent to shows them as "Schedule not checked", without a notice

### Requirement: A Postponement stored before Check Times gets its creation time

A Postponement stored before Check Times existed SHALL get its creation time as the Check Time of every source it holds data from: both team schedules when a Proposed Date has clash data, the home club's schedule when a Proposed Date has a Venue Occupancy count. A source without data, and a Postponement without a creation time, SHALL get none.

#### Scenario: Checked before the change

- **WHEN** a Postponement created on 3 November 2026 with clash data and Venue Occupancy counts is opened after the change
- **THEN** its three Check Times are its creation time on 3 November 2026

#### Scenario: Never checked

- **WHEN** a Postponement whose Proposed Dates have no clash data and no Venue Occupancy count is opened after the change
- **THEN** it has no Check Time

### Requirement: The schedule chip's popup names both teams

The popup of a "clashes" or "No other matches" chip SHALL name the home team and the guest team, and under each its Clashes as the Match's start time and opponent ("7:00 PM vs Port"), "No other matches" when it has none, or "Not checked" when its schedule was never checked for that date. A Clash with a Match without a time SHALL read "vs Port, time not set".

#### Scenario: Clashes of both teams

- **WHEN** a captain opens the chip "3 clashes"
- **THEN** the popup lists the home team's Matches under its name and the guest team's under its name

#### Scenario: Clash with a Match without a time

- **WHEN** a clashing Match has no time
- **THEN** its line reads "vs Solothurn, time not set"

#### Scenario: One team clear

- **WHEN** only the home team has a Clash
- **THEN** the popup says "No other matches" under the guest team

#### Scenario: One team never checked

- **WHEN** the home team has a Clash and the guest team was never checked for that date
- **THEN** the popup says "Not checked" under the guest team

### Requirement: "Not checked" names the next step only where it helps

A popup that shows a missing result SHALL point to "Refresh schedule check" only when that button is on the page and its check can deliver the result. This SHALL hold for the schedule chip in every state and for "Venue occupancy not checked".

#### Scenario: Organizer, never checked

- **WHEN** the Organizer opens "Schedule not checked" on a Voting Postponement with team identities
- **THEN** the popup says "No result for this date." and "Next: choose 'Refresh schedule check'."

#### Scenario: One Clash, the other team missing

- **WHEN** the Organizer opens "1 clash" on a Voting Postponement and the guest team was never checked
- **THEN** the popup says "Not checked" under the guest team and "Next: choose 'Refresh schedule check'."

#### Scenario: Opponent Captain, only the other team missing

- **WHEN** the Opponent Captain's team was checked, the Organizer's was not, and the Opponent Captain opens "Schedule not checked"
- **THEN** the popup says "Not checked" under the Organizer's team and names no next step

#### Scenario: Confirmed, one team checked

- **WHEN** a captain opens "Schedule not checked" on a Confirmed Postponement and one team has a result
- **THEN** the popup names both teams' results and no next step

### Requirement: "Not checked" without details is plain text

When both teams' results are missing, or the Venue Occupancy result is, the popup SHALL say "No result for this date." and the next step. Without a next step, that text SHALL be plain text and not a chip.

#### Scenario: Confirmed, never checked

- **WHEN** a date of a Confirmed Postponement has no result for either team and no Venue Occupancy result
- **THEN** "Schedule not checked" and "Venue occupancy not checked" are plain text

#### Scenario: Venue Occupancy can never be checked

- **WHEN** the Postponement's home club is unknown
- **THEN** "Venue occupancy not checked" is plain text

### Requirement: A single-team re-check leaves the other team not checked

A schedule check that fetches one team's schedule SHALL NOT record a result for the other team. A team without a result for a date SHALL count as not checked, never as clear, until a check fetches its schedule.

#### Scenario: Opponent Captain checks first

- **WHEN** a Proposed Date was never checked and the Opponent Captain's re-check finds no Clash for their team
- **THEN** both captain pages show "Schedule not checked" for that date
- **AND** the popup says "No other matches" under the Opponent Captain's team and "Not checked" under the Organizer's

#### Scenario: Organizer's check completes it

- **WHEN** the Organizer's check then fetches both schedules and finds no Clash
- **THEN** both captain pages show "No other matches" for that date
