# Spec Delta

## ADDED Requirements

### Requirement: Add player refuses a name already on the team

In "Your team roster", adding a name that a Player of the Opponent Captain's team already carries, ignoring letter case and surrounding spaces, SHALL be refused with HTTP status 400 and the message "Player name is already on this team" ("Spielername ist schon im Team"). The message SHALL appear and be announced like the blank-name message, and the entered name SHALL stay in the field. The message's place SHALL exist in the page's initial render.

#### Scenario: Same name in another letter case

- **WHEN** the roster holds "Luca Rossi" and the Opponent Captain adds "LUCA ROSSI"
- **THEN** no Player is added
- **AND** the form says "Player name is already on this team" and the field still holds "LUCA ROSSI"

#### Scenario: Shown at the field

- **WHEN** the form shows the message
- **THEN** the name field is marked invalid and described by the message
- **AND** the automated accessibility check passes

#### Scenario: A name of the other team

- **WHEN** the Organizer's team holds "Anna Meier" and the Opponent Captain adds "Anna Meier"
- **THEN** the Player appears in the Opponent Captain's roster
