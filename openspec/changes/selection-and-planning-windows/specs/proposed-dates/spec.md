## MODIFIED Requirements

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

The Planning Window has ended once its last day is today or earlier. From then on the Organizer page SHALL NOT render the generator or the single-date form; it SHALL show one sentence in their place that names its last day in the page's date format and why the window ends there: the 4-week window after the original Match, or the original Match's half-year. The server SHALL refuse both forms' requests. The note SHALL appear in the initial render and in every partial update that would otherwise render the forms.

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
