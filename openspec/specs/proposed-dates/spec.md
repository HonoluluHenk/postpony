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

The generator's From SHALL default to the Planning Window's first day and its To to the Planning Window's last day. A generator error SHALL be shown at the field it concerns: at From, at To, or in flow under the weekday row whose time is invalid. After a failed Generate the forms SHALL stay open with the entered values, and keyboard focus SHALL stay on the Generate button.

#### Scenario: Defaults produce a valid range

- **WHEN** the Organizer opens the generator while the Planning Window is open
- **THEN** From shows the Planning Window's first day and To shows its last day
- **AND** generating with these defaults is accepted in every Locale

#### Scenario: From defaults to the half-year start

- **WHEN** today is 20.12.2026 and the original Match is on 14.01.2027
- **THEN** From shows 01.01.2027 and To shows 11.02.2027

#### Scenario: To defaults to the half-year end

- **WHEN** today is 10.06.2027 and the original Match is on 20.06.2027
- **THEN** From shows 10.06.2027 and To shows 30.06.2027

#### Scenario: Invalid weekday time

- **WHEN** the Organizer submits a row with a time that cannot be parsed
- **THEN** "Enter a valid time" appears under that row and the row's time control is marked invalid
- **AND** no dates are added

#### Scenario: Invalid range

- **WHEN** From is before the Planning Window's first day, or To is not after From, or To is after the Planning Window's last day
- **THEN** the error appears at the From or To field it concerns
- **AND** no dates are added

#### Scenario: To not after From names the bound on To

- **WHEN** today is 01.12.2026, the original Match is on 07.12.2026, and the Organizer generates with From 20.12.2026 and To 15.12.2026
- **THEN** no dates are added
- **AND** To shows "Date must be after 'From' and in the first half of the season: 12/31/2026 or earlier" ("Datum muss nach «Von» und in der Vorrunde liegen: 31.12.2026 oder früher"), the same message as a To after the Planning Window's last day

#### Scenario: To after the half-year end

- **WHEN** the original Match is on 20.06.2027 and the Organizer generates with To 05.07.2027
- **THEN** no dates are added
- **AND** To shows "Date must be after 'From' and in the second half of the season: 06/30/2027 or earlier" ("Datum muss nach «Von» und in der Rückrunde liegen: 30.06.2027 oder früher"), with the date in the Locale's format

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

Proposed Dates SHALL be placeable only within the Planning Window, a league rule bound to the original Match's half-year (1 January–30 June or 1 July–31 December). Its first day SHALL be the later of today and the half-year's start. Its last day SHALL be the earlier of 4 weeks after the original date and the half-year's end. Without an original Match it SHALL run from today to 4 weeks from today. The generator and the single-date form SHALL apply the same bounds, both days included.

#### Scenario: Date after the last day is refused

- **WHEN** the Organizer submits a single date after the Planning Window's last day, and 4 weeks after the original Match is that last day
- **THEN** no date is created
- **AND** the field shows "Date must be at most 4 weeks after the original match"

#### Scenario: Date after the half-year end is refused

- **WHEN** the original Match is on 20.12.2027 and the Organizer submits a single date on 03.01.2028
- **THEN** no date is created
- **AND** the field shows "Date must be in the first half of the season: 12/31/2027 or earlier" ("Datum muss in der Vorrunde liegen: 31.12.2027 oder früher"), with the date in the Locale's format

#### Scenario: A half-year message names the round

- **WHEN** a date is refused at a half-year bound
- **THEN** the message names the original Match's round: the "first half of the season" ("Vorrunde") for 1 July–31 December, the "second half of the season" ("Rückrunde") for 1 January–30 June

#### Scenario: Date in the past is refused

- **WHEN** the Organizer submits a single date on a day before today, and today is the Planning Window's first day
- **THEN** no date is created
- **AND** the field shows "Date must be today or later"

#### Scenario: Date before the half-year start is refused

- **WHEN** today is 20.12.2026, the original Match is on 14.01.2027, and the Organizer submits a single date on 30.12.2026
- **THEN** no date is created
- **AND** the field shows "Date must be in the second half of the season: 01/01/2027 or later" ("Datum muss in der Rückrunde liegen: 01.01.2027 oder später"), with the date in the Locale's format

#### Scenario: Generator From before the half-year start is refused

- **WHEN** today is 20.12.2026, the original Match is on 14.01.2027, and the Organizer generates with From 28.12.2026
- **THEN** no dates are added
- **AND** the half-year start message appears at From

#### Scenario: A Match early in a half-year keeps today as the first day

- **WHEN** today is 03.07.2027 and the original Match is on 10.07.2027
- **THEN** the Planning Window runs from today, 03.07.2027, to 07.08.2027

#### Scenario: A Match late in a half-year ends at the half-year end

- **WHEN** today is 15.12.2027 and the original Match is on 20.12.2027
- **THEN** the Planning Window runs from 15.12.2027 to 31.12.2027

#### Scenario: The last day and today are accepted

- **WHEN** the Organizer submits a single date on the Planning Window's last day, or at any time today while today is the first day
- **THEN** the Proposed Date is created

#### Scenario: The half-year start and end are accepted

- **WHEN** the Planning Window's first day is the half-year start, or its last day is the half-year end, and the Organizer submits a single date at any time of that day
- **THEN** the Proposed Date is created

#### Scenario: The date picker follows the bounds

- **WHEN** the Organizer opens the single-date picker
- **THEN** days before the Planning Window's first day and days after its last day cannot be picked

### Requirement: Ended Planning Window

The Planning Window has ended once its last day is today or earlier. From then on the Organizer page SHALL NOT render the generator or the single-date form; it SHALL show one sentence in their place. This note SHALL appear in the initial render and in every partial update that would otherwise render the forms.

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

#### Scenario: Window ended by the half-year

- **WHEN** today is 31.12.2027 and the original Match is on 31.12.2027
- **THEN** the note says "The first half of the season ran until 12/31/2027, so you can't add more dates." ("Die Vorrunde lief bis 31.12.2027, du kannst keine Termine mehr hinzufügen."), with the date in the page's date format

#### Scenario: Window ended by the 4 weeks

- **WHEN** the Planning Window's last day is 4 weeks after the original Match and that day is today or earlier
- **THEN** the note keeps the 4-week sentence naming that day

### Requirement: The note of an ended Planning Window names its last day and the reason

The sentence shown in place of the generator and the single-date form SHALL name the Planning Window's last day in the page's date format and why the window ends there: the 4-week window after the original Match, or the original Match's half-year.

#### Scenario: Last day and reason

- **WHEN** the Organizer page shows the note of an ended Planning Window
- **THEN** the note names the window's last day in the page's date format
- **AND** it says whether the 4-week window after the original Match or the original Match's half-year ends the window there

### Requirement: Add requests are refused once the Planning Window has ended

Once the Planning Window has ended, the server SHALL refuse the requests of both the generator and the single-date form.

#### Scenario: Request of either form

- **WHEN** the server receives a request of the generator or of the single-date form after the Planning Window has ended
- **THEN** it refuses the request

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

The generator SHALL remember the Organizer team's last-used weekday times, the Venue Occupancy Limit of every weekday row and the Venue selection on the device in use, scoped to that team through its click-tt Team Identity, and SHALL prefill the grid and the Venue select with them when the generator is next shown for that team. From and To SHALL NOT be remembered. When the Organizer team has no click-tt Team Identity, the generator SHALL NOT prefill.

#### Scenario: Times and venue prefill on the next visit

- **WHEN** an Organizer has submitted the generator for a team and later opens the Organizer page of the same team again
- **THEN** the grid shows the previously used weekday times
- **AND** the Venue select shows the previously used Venue when it is still part of the Postponement's Venue list

#### Scenario: Limits prefill on the next visit

- **WHEN** an Organizer has submitted the generator with a limit of 2 on the Saturday row and later opens the Organizer page of the same team again
- **THEN** the Saturday row shows the limit 2
- **AND** every row submitted with "No limit" shows "No limit"

#### Scenario: A limit on a row without a time is remembered

- **WHEN** an Organizer submits the generator with a limit of 3 on the Wednesday row and no Wednesday time
- **THEN** on the next visit for that team the Wednesday row shows the limit 3 and no time

#### Scenario: "No limit" replaces a remembered limit

- **WHEN** a limit of 2 is remembered for the Saturday row and the Organizer submits the generator with "No limit" on that row
- **THEN** on the next visit for that team the Saturday row shows "No limit"

#### Scenario: Nothing remembered for the limits

- **WHEN** the device remembers times for the team but no limits, or a remembered limit is not one the row offers
- **THEN** the affected rows show "No limit"
- **AND** the remembered weekday times still prefill

#### Scenario: Submitted limits stay after a refused submit

- **WHEN** the Organizer changes a row's remembered limit and the submit is refused, for example because of an invalid time
- **THEN** the row shows the limit the Organizer submitted

#### Scenario: The memory follows the team, not the side

- **WHEN** the same team is the Organizer's team in two Postponements and on different sides (home and away)
- **THEN** the weekday times and limits remembered from the first Postponement prefill the generator in the second

#### Scenario: Remembered Venue no longer exists

- **WHEN** the remembered venue number is not present in the Postponement's Venue list
- **THEN** the Venue select keeps its default option
- **AND** the remembered weekday times still prefill

#### Scenario: Clearing every time forgets the slate

- **WHEN** an Organizer clears every weekday time in the grid and submits the generator
- **THEN** the generator no longer prefills weekday times on a later visit for that team
- **AND** the limits submitted with it still prefill

#### Scenario: No team identity means no memory

- **WHEN** the Organizer team has no click-tt Team Identity
- **THEN** the generator does not prefill the grid on any visit

### Requirement: Remembered times are independent of the Locale

The remembered generator values SHALL be independent of the display Locale: time tokens captured under one Locale MUST re-render under any other Locale as the same wall-clock time.

#### Scenario: Same slate renders in any Locale

- **WHEN** a slate was captured for a team under one Locale and the generator is next shown under a different Locale on the same device
- **THEN** every remembered weekday time appears in the current Locale's time format and represents the same wall-clock time
