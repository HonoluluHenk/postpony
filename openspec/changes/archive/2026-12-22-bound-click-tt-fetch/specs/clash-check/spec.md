# Spec Delta

## MODIFIED Requirements

### Requirement: Transient failure never blocks saving

A schedule check that fails transiently SHALL NOT block saving: the Proposed Dates keep their previous clash data and the Postponement SHALL carry `clashDataStale` until the next successful check clears it. A team schedule that click-tt does not deliver within the time limit SHALL count as such a transient failure.

#### Scenario: Failed refresh still saves

- **WHEN** a manual refresh fails transiently
- **THEN** the dates keep their last valid clash data
- **AND** `clashDataStale` is set
- **AND** a later successful check clears `clashDataStale`

#### Scenario: Team schedule does not arrive in time

- **WHEN** the Organizer proposes dates and click-tt does not deliver a team's schedule within the time limit
- **THEN** the check is abandoned at the limit and the Proposed Dates are saved without fresh clash data
- **AND** `clashDataStale` is set

#### Scenario: Home club schedule does not arrive in time

- **WHEN** both team schedules arrive but click-tt does not deliver the home club's schedule within the time limit
- **THEN** the Clashes are computed and saved as for a successful check
- **AND** the dates have no Venue Occupancy result
