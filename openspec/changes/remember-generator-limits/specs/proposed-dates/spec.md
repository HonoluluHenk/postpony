# Spec Delta

## MODIFIED Requirements

### Requirement: Generator days and times are remembered per team

The generator SHALL remember the Organizer team's last-used weekday times, the Venue Occupancy Limit of every weekday row and the Venue selection on the device in use, scoped to that team through its click-tt Team Identity, and SHALL prefill the grid and the Venue select with them when the generator is next shown for that team. From and To SHALL NOT be remembered. When the Organizer team has no click-tt Team Identity, the generator SHALL NOT prefill.

#### Scenario: Times and venue prefill on the next visit

- **WHEN** an Organizer has submitted the generator for a team and later opens the Organizer page of the same team again
- **THEN** the grid shows the previously used weekday times
- **AND** the Venue select shows the previously used Venue when it is still part of the Postponement's Venue list

#### Scenario: Limits prefill on the next visit

- **WHEN** an Organizer has submitted the generator with a limit of 2 on the Saturday row and later opens the Organizer page of the same team again
- **THEN** the Saturday row shows the limit 2
- **AND** every row submitted with "No limit" shows "No limit"

#### Scenario: A limit on a row without a time is remembered

- **WHEN** an Organizer submits the generator with a limit of 3 on the Wednesday row and no Wednesday time
- **THEN** on the next visit for that team the Wednesday row shows the limit 3 and no time

#### Scenario: "No limit" replaces a remembered limit

- **WHEN** a limit of 2 is remembered for the Saturday row and the Organizer submits the generator with "No limit" on that row
- **THEN** on the next visit for that team the Saturday row shows "No limit"

#### Scenario: Nothing remembered for the limits

- **WHEN** the device remembers times for the team but no limits, or a remembered limit is not one the row offers
- **THEN** the affected rows show "No limit"
- **AND** the remembered weekday times still prefill

#### Scenario: Submitted limits stay after a refused submit

- **WHEN** the Organizer changes a row's remembered limit and the submit is refused, for example because of an invalid time
- **THEN** the row shows the limit the Organizer submitted

#### Scenario: The memory follows the team, not the side

- **WHEN** the same team is the Organizer's team in two Postponements and on different sides (home and away)
- **THEN** the weekday times and limits remembered from the first Postponement prefill the generator in the second

#### Scenario: Remembered Venue no longer exists

- **WHEN** the remembered venue number is not present in the Postponement's Venue list
- **THEN** the Venue select keeps its default option
- **AND** the remembered weekday times still prefill

#### Scenario: Clearing every time forgets the slate

- **WHEN** an Organizer clears every weekday time in the grid and submits the generator
- **THEN** the generator no longer prefills weekday times on a later visit for that team
- **AND** the limits submitted with it still prefill

#### Scenario: No team identity means no memory

- **WHEN** the Organizer team has no click-tt Team Identity
- **THEN** the generator does not prefill the grid on any visit
