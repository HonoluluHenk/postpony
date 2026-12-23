# concurrent-changes Specification

## Purpose

Defines what happens when two people change one Postponement at the same moment: which changes are both kept, which one is refused with the reload notice, and that a refused change saves nothing.

## Requirements

### Requirement: Simultaneous changes to different parts are both kept

Two changes are simultaneous when each was started before the other was saved. When two simultaneous changes to one Postponement touch different Players, Proposed Dates or Votes, the system SHALL save both and SHALL refuse neither. Deleting a Proposed Date is the exception below.

#### Scenario: Two Participants vote at the same moment

- **WHEN** two Participants of one Postponement submit their Votes at the same moment
- **THEN** both submissions are saved
- **AND** neither Participant sees a conflict notice

#### Scenario: A Participant votes while a captain changes the roster

- **WHEN** a Participant submits Votes at the moment a captain adds a Player
- **THEN** the Votes are saved and the Player is added

#### Scenario: Two visitors join at the same moment

- **WHEN** two visitors enter different new names on the join page at the same moment
- **THEN** both become Players of their team and both reach the vote view

#### Scenario: Both captains work on different Proposed Dates

- **WHEN** the Organizer hides one Proposed Date at the moment the Opponent Captain marks another one Accepted
- **THEN** the first date is hidden and the second is Accepted

### Requirement: The later of two simultaneous changes to the same part is refused

When two simultaneous changes touch the same Proposed Date or the same Vote, the system SHALL keep the one saved first and SHALL refuse the other with HTTP status 409 and the message "Another change was saved in the meantime. Reload the page and try your change again." in the page's language. Two simultaneous additions of the same name to one team, ignoring letter case, count as changes to the same part, whoever makes them.

#### Scenario: Hide and Accepted on the same Proposed Date

- **WHEN** the Organizer hides a Proposed Date at the moment the Opponent Captain marks that same date Accepted, and the hide is saved first
- **THEN** the date is hidden
- **AND** the Opponent Captain's change is refused with HTTP status 409 and the message
- **AND** after a reload the date is not Accepted

#### Scenario: One Participant votes from two tabs

- **WHEN** a Participant changes their Vote on one Proposed Date in two tabs at the same moment
- **THEN** the Vote holds the value saved first
- **AND** the other tab's change is refused with HTTP status 409 and the message

#### Scenario: Both captains add the same name

- **WHEN** the Organizer and the Opponent Captain add "Bruno" to the same team at the same moment
- **THEN** the team holds one "Bruno"
- **AND** the later request is refused with HTTP status 409 and the message

### Requirement: A change to the Postponement itself tolerates no simultaneous change

A change that alters a Postponement's Status or its confirmed date SHALL be refused with HTTP status 409 and the same message when any other change to that Postponement was saved at the same moment. Every other change SHALL be refused the same way when the Status or the confirmed date changed at the same moment.

#### Scenario: Confirm while a Vote is saved

- **WHEN** the Organizer chooses "Confirm date" at the moment a Participant's Vote is saved, and the Vote is saved first
- **THEN** the Vote is kept
- **AND** the confirm is refused with HTTP status 409 and the message, and the Status stays `Voting`
- **AND** after a reload the Organizer sees the tally with that Vote and can confirm

#### Scenario: A Vote while the Organizer confirms

- **WHEN** a Participant submits a Vote at the moment the Organizer confirms a date, and the confirm is saved first
- **THEN** the Status is `Confirmed`
- **AND** the Vote is refused with HTTP status 409 and the message

#### Scenario: Confirm while the same date is hidden

- **WHEN** the Organizer confirms a Proposed Date in one tab at the moment a second tab hides that date, and the hide is saved first
- **THEN** the confirm is refused with HTTP status 409 and the message
- **AND** the Postponement is never `Confirmed` on a hidden date

#### Scenario: The first Proposed Date while a visitor joins

- **WHEN** the Organizer adds the first Proposed Date of a Draft Postponement at the moment a visitor joins, and the join is saved first
- **THEN** the visitor is a Player
- **AND** adding the date is refused with HTTP status 409 and the message, and the Status stays `Draft`

### Requirement: Deleting a Proposed Date tolerates no simultaneous change

Deleting a Proposed Date SHALL be refused with HTTP status 409 and the same message when any other change to that Postponement was saved at the same moment.

#### Scenario: Deleting a date while it is accepted

- **WHEN** the Organizer deletes a Proposed Date at the moment the Opponent Captain marks it Accepted, and the acceptance is saved first
- **THEN** the deletion is refused with HTTP status 409 and the message
- **AND** after a reload the date is still there and Accepted

#### Scenario: Deleting the last two dates from two tabs

- **WHEN** the Organizer deletes each of the last two Proposed Dates in its own tab at the same moment
- **THEN** the later deletion is refused with HTTP status 409 and the message
- **AND** the Postponement is never `Voting` without a Proposed Date

### Requirement: A schedule check does not block Votes and joins

A schedule check SHALL NOT cause a simultaneous Vote or join to be refused and SHALL NOT be refused because of one.

#### Scenario: A Participant votes during a schedule check

- **WHEN** a Participant submits a Vote at the moment a captain's schedule check is saved
- **THEN** the Vote and the check's results are both saved, whichever comes first

### Requirement: A change that depends on something just removed is refused

A Vote on a Proposed Date that is deleted at the same moment, and a Vote by a Player who is removed at the same moment, SHALL be refused with HTTP status 409 and the same message. No Vote SHALL remain for a Player or a Proposed Date that no longer exists.

#### Scenario: Voting on a date that is being deleted

- **WHEN** a Participant submits a Vote on a Proposed Date at the moment the Organizer deletes that date, and the deletion is saved first
- **THEN** the Vote is refused with HTTP status 409 and the message
- **AND** no Vote exists for the deleted date

#### Scenario: Voting as a Player who is being removed

- **WHEN** a Participant submits Votes at the moment the Opponent Captain removes that Player, and the removal is saved first
- **THEN** the Votes are refused with HTTP status 409 and the message
- **AND** no Vote of the removed Player exists

### Requirement: A refused change saves nothing

A change SHALL be saved completely or not at all. When any part of a change is refused, the system SHALL save none of it and SHALL leave the Postponement as the other change left it.

#### Scenario: One of several Votes cannot be saved

- **WHEN** a Participant submits Votes on three Proposed Dates at the moment the Organizer deletes one of them, and the deletion is saved first
- **THEN** the whole submission is refused with HTTP status 409 and the message
- **AND** none of the three Votes is saved

### Requirement: A request that changes nothing never conflicts

A request that leaves the Postponement as it was SHALL NOT be refused for a simultaneous change and SHALL NOT cause one to be refused.

#### Scenario: Picking an existing name while the Organizer confirms

- **WHEN** a visitor picks their name from the roster at the moment the Organizer confirms a date
- **THEN** the confirm is saved
- **AND** the visitor is not shown a conflict notice
