# Spec Delta

## MODIFIED Requirements

### Requirement: List actions

Under the "Proposed dates" heading the Voting view SHALL offer, as secondary (bordered) buttons, "Export as calendar (.ics)" while at least one date is votable and "Refresh schedule check" while the Postponement can be checked and has dates. With more than one date it SHALL offer a sort control with the options Date and Availability; the chosen order SHALL survive later updates. Sorted by date, the rows SHALL be grouped under one heading per week.

#### Scenario: Sort is kept

- **WHEN** the Organizer sorts by availability and then hides a date
- **THEN** the list is still sorted by availability

#### Scenario: Failed refresh

- **WHEN** a schedule refresh fails, for whatever reason, and a Proposed Date has clash data
- **THEN** the page says it could not refresh and is showing the previous results

#### Scenario: Failed refresh without earlier results

- **WHEN** a schedule refresh fails, for whatever reason, and no Proposed Date has clash data
- **THEN** the page says 'Schedule check failed. Try again with "Refresh schedule check".'
- **AND** it does not say "Schedule check refreshed"

#### Scenario: Venue Occupancy count kept

- **WHEN** a schedule refresh fetches both team schedules but not the home club's schedule, and a Proposed Date keeps a Venue Occupancy count from an earlier check
- **THEN** the page says "Schedule check refreshed"
- **AND** an alert says "Couldn't refresh venue occupancy — the previous counts are kept."

## ADDED Requirements

### Requirement: The refresh tooltip names the Check Time

The tooltip of "Refresh schedule check" SHALL say "Re-check both teams' schedules and the venue occupancy on click-tt.ch." and, once both team schedules have a Check Time, SHALL end with the oldest of the Postponement's Check Times, as "Last checked: " followed by the date and time in the page's date format and Swiss time. While a team schedule has no Check Time the tooltip SHALL have no such sentence. The page SHALL show the Check Time nowhere else.

#### Scenario: After the Organizer's check

- **WHEN** the Organizer's last successful check ran on Tuesday 22 December 2026 at 14:05 Swiss time and the page is shown in English
- **THEN** the tooltip ends with "Last checked: Tu December 22 2:05 PM 2026."

#### Scenario: The Opponent Captain re-checked later

- **WHEN** the Opponent Captain re-checked their own side after the Organizer's last check
- **THEN** the Organizer's tooltip still names the time of the Organizer's last check

#### Scenario: A kept Venue Occupancy count

- **WHEN** the last check fetched both team schedules but not the home club's schedule
- **THEN** the tooltip names the home club's older Check Time

#### Scenario: Never checked

- **WHEN** the Postponement has no Check Time
- **THEN** the tooltip reads "Re-check both teams' schedules and the venue occupancy on click-tt.ch.", without "Last checked"

#### Scenario: Only the Opponent Captain has checked

- **WHEN** the Organizer's check never succeeded and the Opponent Captain's re-check of their own side did
- **THEN** the Organizer's tooltip has no "Last checked" sentence

### Requirement: The Check Time reaches keyboard and screen reader users on the Organizer page

The "Last checked" sentence SHALL be part of the accessible description of "Refresh schedule check", in the first page load and in every partial update. After a refresh the focus SHALL stay on the button.

#### Scenario: Screen reader

- **WHEN** a screen reader user focuses "Refresh schedule check"
- **THEN** the description read after the button's name includes the "Last checked" sentence

#### Scenario: Focus after a refresh

- **WHEN** the Organizer refreshes the schedule check with the keyboard
- **THEN** "Refresh schedule check" still has the focus
- **AND** its description names the new Check Time
