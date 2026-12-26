# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
