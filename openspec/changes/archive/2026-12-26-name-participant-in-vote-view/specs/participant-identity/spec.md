## ADDED Requirements

### Requirement: The vote view names the Participant

The vote view SHALL name the Participant whose Votes it changes in its heading, by the Player's stored name exactly as stored, and SHALL offer Switch Participant beside that name, with and without JavaScript. The name informs and does not verify: there is no account and no proof of identity (ADR-0002, ADR-0013). Two teammates with one name share one Participant (ADR-0033), and the view SHALL NOT tell them apart.

#### Scenario: Shared device

- **WHEN** a Player opens the invitation link on a device that holds a teammate's Participant identity
- **THEN** the heading of the vote view names that teammate, and Switch Participant is beside the name

#### Scenario: Entered roster name

- **WHEN** the roster holds "Anna Meier" and a visitor enters "anna meier"
- **THEN** the heading names "Anna Meier"

#### Scenario: Name with special characters

- **WHEN** a Player's name holds characters such as `<`, `&` or `$`
- **THEN** the heading shows the name as it was entered

#### Scenario: Naming the next Participant

- **WHEN** a Participant uses Switch Participant and joins as another Player
- **THEN** the heading names the other Player
