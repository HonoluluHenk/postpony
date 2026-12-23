# Spec Delta

## ADDED Requirements

### Requirement: A name on the roster joins as that Player

A visitor who enters a name that a Player of their team already carries, ignoring letter case and surrounding spaces, SHALL join as that Player. No second Player SHALL be added.

#### Scenario: Typing a roster name

- **WHEN** the roster holds "Anna Meier" and a visitor enters "anna meier" and chooses "Continue"
- **THEN** they reach the vote view as the Participant "Anna Meier"
- **AND** the roster still holds one "Anna Meier"

### Requirement: The same new name entered twice becomes one Player

When two visitors of one team enter the same new name at the same moment, the team SHALL get one Player with that name. The visitor saved first SHALL join as that Player; the other request SHALL be refused with HTTP status 409 and the message "Another change was saved in the meantime. Reload the page and try your change again." in the page's language.

#### Scenario: Two visitors enter the same new name

- **WHEN** two visitors of one team enter "Bruno" at the same moment, a name not yet on the roster
- **THEN** the team holds one Player "Bruno"
- **AND** one visitor reaches the vote view as "Bruno"
- **AND** the other is refused with HTTP status 409 and the message

#### Scenario: After the refusal

- **WHEN** the refused visitor reloads the page and lets the browser send the form again
- **THEN** they reach the vote view as "Bruno"
- **AND** the team still holds one "Bruno"

#### Scenario: Opening the invitation link after the refusal

- **WHEN** the refused visitor opens their invitation link again instead
- **THEN** "Bruno" is in the name list and they can pick it
