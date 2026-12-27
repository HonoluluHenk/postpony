# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: A Postponement is single-club`
- TO: `### Requirement: A Postponement knows its home club`

## MODIFIED Requirements

### Requirement: A Postponement knows its home club

Every Postponement SHALL carry a `clubId`: the click-tt id of its home club, recorded at creation. When the home club cannot be determined, `clubId` SHALL be `DEFAULT_CLUB_ID` ('default-club'), which means "unknown", and the Postponement SHALL have no Venue Occupancy. The `clubId` SHALL NOT restrict who can open a Postponement: the system has no tenants (ADR-0001 withdrawn).

#### Scenario: The home club is known

- **WHEN** a Postponement is created from a Match whose home club click-tt.ch names
- **THEN** its `clubId` is that club's click-tt id
- **AND** a Schedule Check of the Organizer fetches that club's schedule for Venue Occupancy

#### Scenario: Default club is applied

- **WHEN** a Postponement is created and its home club cannot be determined
- **THEN** its `clubId` is 'default-club'
- **AND** a Schedule Check yields no Venue Occupancy
