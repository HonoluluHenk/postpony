# Spec Delta

## MODIFIED Requirements

### Requirement: Set all

Above the dates the vote view SHALL offer "Set all" with three secondary (bordered) buttons, each named in full for assistive technology ("Set all: Yes"). Choosing one SHALL set every listed date to that value, overwriting earlier picks, and save directly, with and without JavaScript. The three buttons SHALL fit on one line at 390 px width in English and German.

#### Scenario: One answer for every date

- **WHEN** a Participant chooses "Set all: No" after having picked "Yes" on one date
- **THEN** every date shows "No" and the Votes are saved

#### Scenario: Without JavaScript

- **WHEN** a Participant without JavaScript chooses "Set all: No"
- **THEN** every listed date is saved as "No" and shown so on the returned page
