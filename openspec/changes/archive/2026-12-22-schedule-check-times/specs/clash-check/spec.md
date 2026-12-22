# Spec Delta

## MODIFIED Requirements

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

### Requirement: Transient failure never blocks saving

A schedule check that fails transiently SHALL NOT block saving: the Proposed Dates keep the clash data they had, a date that had none stays not checked, and no Check Time moves. A team schedule that click-tt does not deliver within the time limit SHALL count as such a transient failure.

#### Scenario: Failed refresh still saves

- **WHEN** a manual refresh fails transiently
- **THEN** the dates keep their last valid clash data
- **AND** every Check Time is what it was before

#### Scenario: Team schedule does not arrive in time

- **WHEN** the Organizer proposes dates and click-tt does not deliver a team's schedule within the time limit
- **THEN** the check is abandoned at the limit and the Proposed Dates are saved without fresh clash data
- **AND** the new dates show "Team schedule: not checked"

#### Scenario: Home club schedule does not arrive in time

- **WHEN** both team schedules arrive but click-tt does not deliver the home club's schedule within the time limit
- **THEN** the Clashes are computed and saved as for a successful check
- **AND** the dates keep the Venue Occupancy counts they had, and a date that had none has no Venue Occupancy result

## ADDED Requirements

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
- **THEN** the new date shows "Venue occupancy: not checked"
- **AND** the earlier dates keep their counts

#### Scenario: The next successful check replaces the count

- **WHEN** a later check fetches the home club's schedule
- **THEN** every date gets its count from that check

### Requirement: A failed schedule check is reported once

The partial update that answers a request whose schedule check failed, for whatever reason, SHALL say so in an alert. A match without team identities has nothing to check, so adding dates to it SHALL report no failure. The system SHALL NOT remember that an attempt failed: a later page load SHALL show no such notice.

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
- **AND** the dates saved without clash data show "Team schedule: not checked"

#### Scenario: Adding dates without a partial update

- **WHEN** the Organizer adds dates through a full page request and the team schedules cannot be fetched
- **THEN** the dates are saved and the page the browser is sent to shows them as "Team schedule: not checked", without a notice

### Requirement: A Postponement stored before Check Times gets its creation time

A Postponement stored before Check Times existed SHALL get its creation time as the Check Time of every source it holds data from: both team schedules when a Proposed Date has clash data, the home club's schedule when a Proposed Date has a Venue Occupancy count. A source without data, and a Postponement without a creation time, SHALL get none.

#### Scenario: Checked before the change

- **WHEN** a Postponement created on 3 November 2026 with clash data and Venue Occupancy counts is opened after the change
- **THEN** its three Check Times are its creation time on 3 November 2026

#### Scenario: Never checked

- **WHEN** a Postponement whose Proposed Dates have no clash data and no Venue Occupancy count is opened after the change
- **THEN** it has no Check Time
