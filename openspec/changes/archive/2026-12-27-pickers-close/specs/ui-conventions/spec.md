# Spec Delta

## ADDED Requirements

### Requirement: Date and time pickers close

An open date or time picker SHALL close on Escape, on a press outside it, on a second press on its button and when another picker opens. A press on the picker or its own field SHALL NOT close it. After Escape, focus SHALL stay in the field when it was there and SHALL otherwise be on the picker's button. A press outside SHALL leave focus on what was pressed. The page SHALL NOT scroll.

#### Scenario: Escape

- **WHEN** the Organizer opens a picker with its button and presses Escape
- **THEN** the picker closes, focus is on the button and the page has not scrolled

#### Scenario: Press outside

- **WHEN** a picker is open and the Organizer presses another field
- **THEN** the picker closes and that field has focus

#### Scenario: Another picker

- **WHEN** a picker is open and the Organizer opens another one
- **THEN** only the second picker is open

#### Scenario: Open dialog

- **WHEN** a dialog or a chip's popup is open together with a picker and the user presses Escape
- **THEN** the dialog or popup closes first, and the next Escape closes the picker
