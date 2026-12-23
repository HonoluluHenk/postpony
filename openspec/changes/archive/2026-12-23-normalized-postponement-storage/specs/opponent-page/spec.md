# Spec Delta

## ADDED Requirements

### Requirement: Add player refuses a name already on the team

In "Your team roster", adding a name that a Player of the Opponent Captain's team already carries, ignoring letter case and surrounding spaces, SHALL be refused with HTTP status 400 and the message "Player name is already on this team" ("Spielername ist schon in der Mannschaft"). The message SHALL appear and be announced like the blank-name message, and the entered name SHALL stay in the field.

#### Scenario: Same name in another letter case

- **WHEN** the roster holds "Luca Rossi" and the Opponent Captain adds "LUCA ROSSI"
- **THEN** no Player is added
- **AND** the form says "Player name is already on this team" and the field still holds "LUCA ROSSI"

#### Scenario: Shown at the field

- **WHEN** the form shows the message
- **THEN** the name field is marked invalid and described by the message
- **AND** focus stays on the control used, the name field or "Add player"
- **AND** the automated accessibility check passes

#### Scenario: A stale tab after the confirmation

- **WHEN** the Postponement is Confirmed and a stale tab adds a name already on the team
- **THEN** the page shows the alert "The postponement is confirmed: you can no longer change proposed dates or players." ("Die Verschiebung ist bestätigt: Du kannst Termine oder Spieler nicht mehr ändern.")
- **AND** the alert is in view without scrolling, next to the control used
- **AND** the rest of the page is unchanged

#### Scenario: A name of the other team

- **WHEN** the Organizer's team holds "Anna Meier" and the Opponent Captain adds "Anna Meier"
- **THEN** the Player appears in the Opponent Captain's roster
