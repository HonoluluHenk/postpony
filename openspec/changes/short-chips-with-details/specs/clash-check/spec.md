# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Team schedule results are shown as chips`
- TO: `### Requirement: The team schedule result is one chip`

## MODIFIED Requirements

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

## ADDED Requirements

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
