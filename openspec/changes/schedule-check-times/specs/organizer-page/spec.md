# Spec Delta

## MODIFIED Requirements

### Requirement: List actions

Under the "Proposed dates" heading the Voting view SHALL offer, as secondary (bordered) buttons, "Export as calendar (.ics)" while at least one date is votable and "Refresh schedule check" while the Postponement can be checked and has dates. With more than one date it SHALL offer a sort control with the options Date and Availability; the chosen order SHALL survive later updates. Sorted by date, the rows SHALL be grouped under one heading per week.

#### Scenario: Sort is kept

- **WHEN** the Organizer sorts by availability and then hides a date
- **THEN** the list is still sorted by availability

#### Scenario: Failed refresh

- **WHEN** a schedule refresh fails transiently
- **THEN** the page says it could not refresh and is showing the previous results

#### Scenario: Failed refresh without earlier results

- **WHEN** a schedule refresh fails transiently and no Proposed Date has clash data
- **THEN** the page says "Schedule check failed — the dates were saved without clash data. Refresh the check to try again."

#### Scenario: Venue Occupancy count kept

- **WHEN** a schedule refresh fetches both team schedules but not the home club's schedule, and a Proposed Date keeps a Venue Occupancy count from an earlier check
- **THEN** the page says "Schedule check refreshed"
- **AND** an alert says "Couldn't refresh venue occupancy — showing the previous count."

## ADDED Requirements

### Requirement: The refresh tooltip names the Check Time

The tooltip of "Refresh schedule check" SHALL end with the oldest of the Postponement's Check Times, as "Last checked: " followed by the date and time in the page's date format and Swiss time. The sentence SHALL be part of the button's accessible description, in the first page load and in every partial update. Without a Check Time the tooltip SHALL have no such sentence. The page SHALL show the Check Time nowhere else.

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
- **THEN** the tooltip reads as before, without "Last checked"

#### Scenario: Screen reader

- **WHEN** a screen reader user focuses "Refresh schedule check"
- **THEN** the description read after the button's name includes the "Last checked" sentence
