# Spec Delta

## ADDED Requirements

### Requirement: "Set all" covers the dates under it

While the Participant scrolls, "Set all" SHALL stay in view at the top of the screen, and no part of a date SHALL show on it, behind its label or in the space above it. With reduced motion it SHALL stay in its place in the page instead.

#### Scenario: Scrolled list

- **WHEN** a Participant scrolls the vote view until a date is under "Set all", at 320 px, 390 px or 1280 px width
- **THEN** no part of that date is visible on "Set all", behind its label or above it

#### Scenario: Reduced motion

- **WHEN** a Participant who prefers reduced motion scrolls the vote view
- **THEN** "Set all" scrolls away with the page

### Requirement: "Set all" does not hide the option in focus

A vote option that a keyboard user moves to SHALL be visible below the pinned "Set all", and below the alert of a failed "Set all". A tap on an option SHALL NOT scroll the page.

#### Scenario: Moving back through the dates

- **WHEN** a Participant presses Shift+Tab and the option before is under the pinned "Set all"
- **THEN** the page scrolls until that option is fully below "Set all"

## MODIFIED Requirements

### Requirement: Vote-option tooltips sit by their option

A vote-option tooltip SHALL open directly below its own option, stay on screen from 320 px to 1280 px width, and never cover its option, that option's date, or the "Set all" label.

#### Scenario: Keyboard focus

- **WHEN** a keyboard user focuses the "No" option of a date at 390 px width
- **THEN** its tooltip is fully visible next to that option and covers neither the option nor its date

#### Scenario: Narrow German phone

- **WHEN** a German or English vote view is shown at 320 px width and any option is focused
- **THEN** its tooltip stays inside the screen

### Requirement: Vote summary

Below the form the vote view SHALL show a "Vote summary": one table of the Participant's own team's tally per Proposed Date. It SHALL remain a real table at every width, compact on phones, with dates in the page's date format.

#### Scenario: Summary on a phone

- **WHEN** the summary is shown at 320 px or 390 px width
- **THEN** it is a four-column table that fits its card, with every heading and count readable, and assistive technology still reads it as a table
