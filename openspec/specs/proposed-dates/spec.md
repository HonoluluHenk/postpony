## Purpose

Proposed Dates are the Organizer's candidate new times for the postponed Match, produced either one at a time or through the fixed Monday–Sunday Proposed Dates Generator. Each date is anchored inside the Planning Window, may reference a Venue, and carries the three flags (votable, opponentVotable, accepted) that the voting and confirmation logic depends on. Where the forms sit on the Organizer page is defined in organizer-page.

## Requirements

### Requirement: A Proposed Date is anchored in time and place

A Proposed Date SHALL carry a `dateTimeRange` (start and end), the id of its proposer, and optionally a `venueNumber` referencing one of the Postponement's snapshotted Venues (absent means Venue 1). It SHALL also carry three flags: `votable`, `opponentVotable`, and `accepted`.

#### Scenario: New date proposal

- **WHEN** an Organizer proposes a date
- **THEN** the date stores its start and end time and the Organizer as proposer
- **AND** the date is votable by default, opponentVotable by default, and not yet accepted

#### Scenario: Venue assignment

- **WHEN** the Organizer assigns a venue number to a Proposed Date
- **THEN** the date references that Venue from the Postponement's locked Venue list

### Requirement: Proposed Dates are created only in Draft or Voting

The system SHALL accept new Proposed Dates only while the Postponement is `Draft` or `Voting`. In `Confirmed` both forms SHALL be absent from the Organizer page and the server SHALL refuse a creation request (see postponement, the Confirmed lock).

#### Scenario: Creation refused while Confirmed

- **WHEN** a creation request reaches a Confirmed Postponement
- **THEN** no Proposed Date is created
- **AND** the Organizer is told to reopen the Postponement to add Proposed Dates

#### Scenario: Forms return after a reopen

- **WHEN** the Organizer reopens a Confirmed Postponement
- **THEN** both date-creation forms are offered again and new dates are votable

### Requirement: Proposed Dates Generator

The Organizer page SHALL offer the Proposed Dates Generator: a fixed Monday–Sunday grid in which each weekday with a time yields one Proposed Date for every such weekday between From and To, and a weekday left empty is skipped. The weekdays SHALL be locked on Monday–Sunday: they cannot be added, removed, or re-labelled (ADR-0021). A slot that already lies in the past SHALL be skipped, and a slot that already exists as a Proposed Date SHALL NOT be created twice.

#### Scenario: Generating the weekly slate

- **WHEN** the Organizer enters a time for some weekdays and submits
- **THEN** a Proposed Date is created for each populated weekday inside the From–To range
- **AND** empty rows produce no dates

#### Scenario: Weekdays are fixed

- **WHEN** the generator is displayed
- **THEN** the grid always offers the same Monday–Sunday rows
- **AND** the Organizer cannot add, remove, or rename a weekday

#### Scenario: Submitting the same slate twice

- **WHEN** the Organizer submits the generator again with the same times and range
- **THEN** no duplicate Proposed Dates are created

### Requirement: Generator form layout

The generator SHALL show the From, To and Venue fields above the weekday rows. Each weekday row SHALL hold its time and its Venue Occupancy Limit ("No limit" by default, or 1 to 4) side by side (ADR-0029). "Time" and the limit SHALL be named once, as column headers, and every time and limit control SHALL have an accessible name that includes its weekday. The form SHALL carry no help text about skipped days and SHALL fit a 390 px wide screen without horizontal scrolling.

#### Scenario: A row keeps its limit next to its time

- **WHEN** the generator is shown on a 390 px wide screen
- **THEN** in each of the seven rows the limit control sits on the same line as its time, to its right
- **AND** the page does not scroll horizontally

#### Scenario: Controls are named for their weekday

- **WHEN** a screen-reader user moves through the weekday rows
- **THEN** each time control is announced with its weekday, for example "Time (Mo)"
- **AND** each limit control is announced with its weekday, for example "Venue occupancy limit (Mo)"

#### Scenario: A row's limit applies to its dates

- **WHEN** the Organizer sets a limit of 2 on the Saturday row and generates
- **THEN** every Proposed Date created from that row carries a Venue Occupancy Limit of 2

### Requirement: Generator defaults and field errors

The generator's From SHALL default to today and its To to the Planning Window's last day. A generator error SHALL be shown at the field it concerns: at From, at To, or in flow under the weekday row whose time is invalid. After a failed Generate the forms SHALL stay open with the entered values, and keyboard focus SHALL stay on the Generate button.

#### Scenario: Defaults produce a valid range

- **WHEN** the Organizer opens the generator while the Planning Window is open
- **THEN** From shows today and To shows the Planning Window's last day
- **AND** generating with these defaults is accepted in every Locale

#### Scenario: Invalid weekday time

- **WHEN** the Organizer submits a row with a time that cannot be parsed
- **THEN** "Enter a valid time" appears under that row and the row's time control is marked invalid
- **AND** no dates are added

#### Scenario: Invalid range

- **WHEN** From is before today, or To is not after From, or To is after the Planning Window's last day
- **THEN** the error appears at the From or To field it concerns
- **AND** no dates are added

### Requirement: Single-date form

The Organizer page SHALL offer a single-date form ("Add one date") with one date-and-time field and a Venue select. Its errors SHALL be shown at the date field, which is marked invalid and described by the error. An unparsable value SHALL be refused with an error that names the expected format in the Locale's display hint. When the Match's original start has no time, the field SHALL start empty.

#### Scenario: Adding one date

- **WHEN** the Organizer enters a valid date and time inside the Planning Window and submits
- **THEN** one Proposed Date is created with the chosen Venue
- **AND** the page confirms "Proposed date added"

#### Scenario: Unparsable value

- **WHEN** the Organizer submits text that is not a date and time
- **THEN** the field shows an error naming the format, for example "Enter the date and time as MM/DD/YYYY hh:mm am"
- **AND** no date is created

### Requirement: Planning Window

Proposed Dates SHALL be placeable only within the Planning Window, a league rule: from today up to the last day, which is 4 weeks after the Match's original date, or 4 weeks from today when the Postponement has no original Match. The generator and the single-date form SHALL apply the same bounds. A date on the last day SHALL be accepted; a day before today SHALL be refused, while any time today is accepted.

#### Scenario: Date after the last day is refused

- **WHEN** the Organizer submits a single date after the Planning Window's last day
- **THEN** no date is created
- **AND** the field shows "Date must be at most 4 weeks after the original match"

#### Scenario: Date in the past is refused

- **WHEN** the Organizer submits a single date on a day before today
- **THEN** no date is created
- **AND** the field shows "Date must be today or later"

#### Scenario: The last day and today are accepted

- **WHEN** the Organizer submits a single date on the Planning Window's last day, or at any time today
- **THEN** the Proposed Date is created

#### Scenario: The date picker follows the bounds

- **WHEN** the Organizer opens the single-date picker
- **THEN** days before today and days after the last day cannot be picked

### Requirement: Ended Planning Window

The Planning Window has ended once its last day is today or earlier. From then on the Organizer page SHALL NOT render the generator or the single-date form; it SHALL show one sentence in their place that says the 4-week window after the original Match has ended and names its last day in the page's date format. The server SHALL refuse both forms' requests. The note SHALL appear in the initial render and in every partial update that would otherwise render the forms.

#### Scenario: Ended window in Draft

- **WHEN** the Organizer opens a Draft Postponement whose Planning Window has ended
- **THEN** the page shows the note naming the last day
- **AND** no generator, no single-date form, no bookmark line and no "How it works" are shown

#### Scenario: Ended window in Voting

- **WHEN** the Organizer opens a Voting Postponement whose Planning Window has ended
- **THEN** the "Add dates" control is absent and the note sits under the "Proposed dates" heading
- **AND** the existing Proposed Dates stay usable

#### Scenario: Late request is refused

- **WHEN** a stale tab submits either form after the Planning Window has ended
- **THEN** no Proposed Date is created and the answer carries the note

### Requirement: Delete a Proposed Date cascades

Deleting a Proposed Date SHALL cascade-delete its Votes and clear a dangling `confirmedProposedDateId` if that date was the confirmed-history date. Deleting the last Proposed Date of a `Voting` Postponement SHALL move it back to `Draft`. Deleting an unknown date id SHALL be a no-op. Deleting SHALL be refused while the Postponement is `Confirmed`.

#### Scenario: Delete cascades votes

- **WHEN** the Organizer deletes a Proposed Date that has Votes while other dates remain
- **THEN** the date and its Votes are removed
- **AND** the Status is left as it was

#### Scenario: Deleting the last date

- **WHEN** the Organizer deletes the only remaining Proposed Date of a Voting Postponement
- **THEN** the Status becomes `Draft`

#### Scenario: Deleting the confirmed-history date

- **WHEN** the Organizer deletes the date referenced by `confirmedProposedDateId` after a reopen
- **THEN** the `confirmedProposedDateId` reference is cleared

#### Scenario: Unknown date id

- **WHEN** the Organizer deletes a date id that does not exist
- **THEN** nothing changes

### Requirement: Generator days and times are remembered per team

The generator SHALL remember the Organizer team's last-used weekday times and Venue selection on the device in use, scoped to that team through its click-tt Team Identity, and SHALL prefill the grid and the Venue select with them when the generator is next shown for that team. From and To SHALL NOT be remembered. When the Organizer team has no click-tt Team Identity, the generator SHALL NOT prefill.

#### Scenario: Times and venue prefill on the next visit

- **WHEN** an Organizer has submitted the generator for a team and later opens the Organizer page of the same team again
- **THEN** the grid shows the previously used weekday times
- **AND** the Venue select shows the previously used Venue when it is still part of the Postponement's Venue list

#### Scenario: The memory follows the team, not the side

- **WHEN** the same team is the Organizer's team in two Postponements and on different sides (home and away)
- **THEN** the weekday times remembered from the first Postponement prefill the generator in the second

#### Scenario: Remembered Venue no longer exists

- **WHEN** the remembered venue number is not present in the Postponement's Venue list
- **THEN** the Venue select keeps its default option
- **AND** the remembered weekday times still prefill

#### Scenario: Clearing every time forgets the slate

- **WHEN** an Organizer clears every weekday time in the grid and submits the generator
- **THEN** the generator no longer prefills weekday times on a later visit for that team

#### Scenario: No team identity means no memory

- **WHEN** the Organizer team has no click-tt Team Identity
- **THEN** the generator does not prefill the grid on any visit

### Requirement: Remembered times are independent of the Locale

The remembered generator values SHALL be independent of the display Locale: time tokens captured under one Locale MUST re-render under any other Locale as the same wall-clock time.

#### Scenario: Same slate renders in any Locale

- **WHEN** a slate was captured for a team under one Locale and the generator is next shown under a different Locale on the same device
- **THEN** every remembered weekday time appears in the current Locale's time format and represents the same wall-clock time
