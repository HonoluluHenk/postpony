# Spec Delta

## ADDED Requirements

### Requirement: Add player refuses a name already on the team

In "Players", adding a name that a Player of that team already carries, ignoring letter case and surrounding spaces, SHALL be refused with HTTP status 400 and the message "Player name is already on this team" ("Spielername ist schon im Team"). The message SHALL appear and be announced like the blank-name message, the entered name SHALL stay in the field, and the section SHALL stay open. The message's place SHALL exist in the page's initial render.

#### Scenario: Same name in another letter case

- **WHEN** the Organizer's team holds "Anna Meier" and the Organizer adds "anna meier" to that team
- **THEN** no Player is added
- **AND** the form says "Player name is already on this team", the field still holds "anna meier" and the "Players" section is open

#### Scenario: Shown at the field

- **WHEN** the form shows the message
- **THEN** the name field is marked invalid and described by the message
- **AND** the automated accessibility check passes

#### Scenario: The other team may carry the name

- **WHEN** the Organizer's team holds "Anna Meier" and the Organizer adds "Anna Meier" to the other team's roster
- **THEN** the Player appears in the other team's roster

#### Scenario: In German

- **WHEN** the page is in German and the Organizer adds a name already on that team
- **THEN** the form says "Spielername ist schon im Team"
