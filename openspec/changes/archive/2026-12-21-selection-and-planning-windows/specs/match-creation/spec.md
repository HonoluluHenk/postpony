## ADDED Requirements

### Requirement: Selection Window

A Match SHALL be in the Selection Window, a league rule, when its original date is today or later. Only the day counts: a Match earlier today is still in the Selection Window. Only a Match in the Selection Window can be postponed.

#### Scenario: Match today

- **WHEN** a Match's original date is today, at a time already past
- **THEN** the Match is in the Selection Window

#### Scenario: Match yesterday

- **WHEN** a Match's original date is yesterday
- **THEN** the Match is not in the Selection Window

#### Scenario: Match today on the half-year's last day

- **WHEN** today is 31.12.2027 and a Match's original date is 31.12.2027
- **THEN** the Match is in the Selection Window and is listed
- **AND** its Postponement opens with the Planning Window already ended (see proposed-dates)

### Requirement: Matches step lists the Matches in the Selection Window

The matches step SHALL list only the Matches of the chosen team that are in the Selection Window, as a table with the date (weekday in the Locale's abbreviation), the time, the home team, the guest team and a "Select" button. Every row SHALL carry a filled "Select" (a list of equal choices; see ui-conventions), whose accessible name includes the two teams and the date. The list SHALL be the same in the initial render and in every partial update.

#### Scenario: Played Matches are not listed

- **WHEN** the chosen team has Matches before today and Matches from today on
- **THEN** the table lists only the Matches from today on
- **AND** no row carries a "Too late" label and the table has no Note column

#### Scenario: German weekdays

- **WHEN** the matches step is shown with the Locale de-CH
- **THEN** the weekday abbreviations are German ("Do", "Di"), not click-tt's or English ones

#### Scenario: Each Select is named for its Match

- **WHEN** a screen-reader user moves through the Select buttons
- **THEN** each is announced with its Match, for example "Select Thun – Port, Sa 16.01.2027"

### Requirement: No Match in the Selection Window

When the chosen team has no Match in the Selection Window, the matches step SHALL show one sentence instead of the table: "This team has no upcoming matches to postpone." / "Diese Mannschaft hat keine anstehenden Spiele zum Verschieben." The "Back" link SHALL stay.

#### Scenario: Season over

- **WHEN** every Match of the chosen team is before today
- **THEN** the step shows the sentence and no table
- **AND** the "Back" link leads to the teams step

### Requirement: Server refuses a Match outside the Selection Window

The server SHALL refuse to create a Postponement for a Match that is not in the Selection Window, whatever the request carries. It SHALL create nothing and answer with a refusal message that says the Match was played and how to get back to the Matches still listed. A partial request SHALL show the message in the page's error area.

#### Scenario: Stale tab picks yesterday's Match

- **WHEN** a matches step opened yesterday submits "Select" for a Match dated yesterday
- **THEN** no Postponement is created
- **AND** the page shows "This match has already been played and can't be postponed. Reload the page to see the matches you can still postpone." ("Dieses Spiel wurde schon gespielt und kann nicht verschoben werden. Lade die Seite neu, um die Spiele zu sehen, die du noch verschieben kannst.")

## MODIFIED Requirements

### Requirement: Matches step on phones

On a phone-width screen each Match SHALL take a compact row of two lines (date and time; home – guest with "Select"), without per-field labels and without horizontal scrolling, while remaining a real table for assistive technology. A third line for long team names is acceptable.

#### Scenario: Phone at 390 px

- **WHEN** the matches step is shown at 390 px width
- **THEN** every Match takes two lines with "Select" on the teams' line
- **AND** the table's cells keep their table roles and the page does not scroll horizontally

## REMOVED Requirements

### Requirement: Matches step lists every Match

**Reason**: Only a Match in the Selection Window (today or later) can be postponed. Listing played Matches only offered choices the league forbids.
**Migration**: Replaced by "Matches step lists the Matches in the Selection Window". The Note column goes away with the "Too late" label.

### Requirement: Matches whose Planning Window has ended are marked

**Reason**: Played Matches are no longer listed. A listed Match is today or later, so its Planning Window is still open, with one exception: a Match on the half-year's last day (30.06 or 31.12), seen on that same day. That case is rare, and it stays listed without a label, as decided.
**Migration**: None for users. The "Too late" / "Vorbei" label and its tooltip are removed. The server refusal in "Server refuses a Match outside the Selection Window" replaces the "stays selectable" path. In the rare edge case, the Organizer page's ended-window note explains why no date can be added.
