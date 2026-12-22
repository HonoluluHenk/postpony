# Spec Delta

## MODIFIED Requirements

### Requirement: Opponent-triggered refresh of own side

While the Postponement is not `Confirmed`, the opponent page SHALL allow the Opponent Captain to trigger a schedule re-check that refreshes only their own side's Clash lines; when the Opponent Captain's team is the home side, the refresh SHALL also update Venue Occupancy for the checked dates. Once Confirmed the re-check SHALL be neither offered nor run.

#### Scenario: Refresh from the opponent page

- **WHEN** the Opponent Captain triggers a schedule re-check
- **THEN** only their own team's Clash lines are refreshed
- **AND** Venue Occupancy is refreshed as well when their team is the home side
- **AND** the organizer-controlled `votable` flag is not changed by that refresh, even when Venue Occupancy reaches its limit

#### Scenario: Refresh failure never blocks saving

- **WHEN** a schedule check fails transiently
- **THEN** the Proposed Dates keep their last clash data and no Check Time moves
- **AND** the page says it could not refresh and is showing the previous results

#### Scenario: Home club's schedule cannot be fetched

- **WHEN** the Opponent Captain's team is the home side and the re-check fetches the team's schedule but not the home club's schedule
- **THEN** their team's Clash lines are refreshed and the page says "Schedule check refreshed"
- **AND** the Venue Occupancy counts stay what they were

#### Scenario: Refresh once Confirmed

- **WHEN** a stale tab triggers the re-check on a Confirmed Postponement
- **THEN** the request is refused, no schedule is fetched and nothing is saved

## ADDED Requirements

### Requirement: The re-check tooltip names the own side's Check Time

The tooltip of the opponent page's "Refresh schedule check" SHALL end with the Check Time of the Opponent Captain's own team's schedule, as "Last checked: " followed by the date and time in the page's date format and Swiss time. The sentence SHALL be part of the button's accessible description, in the first page load and in every partial update. Without that Check Time the tooltip SHALL have no such sentence. The page SHALL show the Check Time nowhere else.

#### Scenario: After the Opponent Captain's re-check

- **WHEN** the Opponent Captain re-checks on Tuesday 22 December 2026 at 14:05 Swiss time and the page is shown in English
- **THEN** the tooltip ends with "Last checked: Tu December 22 2:05 PM 2026."

#### Scenario: Only the Organizer has checked

- **WHEN** the Organizer's check was the last one to fetch the Opponent Captain's team schedule
- **THEN** the tooltip names the time of that check

#### Scenario: Own side never checked

- **WHEN** the Opponent Captain's team schedule was never fetched
- **THEN** the tooltip reads as before, without "Last checked"
