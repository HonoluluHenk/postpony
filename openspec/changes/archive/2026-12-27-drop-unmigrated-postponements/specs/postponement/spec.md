# Spec Delta

## ADDED Requirements

### Requirement: A Postponement survives a change of its storage

When a release changes how Postponements are stored, every Postponement SHALL open under its existing links, with its Players, Venues, Proposed Dates, Votes, flags and Status as they were, and no captain or Player SHALL have to do anything. One exception holds: a Postponement created before the storage change of 2026-12-25 and not opened between that change and the end of its migration SHALL be deleted (ADR-0033).

#### Scenario: A Postponement opened since the storage change

- **WHEN** a Postponement from before the storage change was opened before the migration ended, and its Organizer opens the bookmarked link afterwards
- **THEN** the page shows the same Status, Proposed Dates, Players and Votes as before
- **AND** the sharing links carry the same passwords

#### Scenario: A Postponement created since the storage change

- **WHEN** a Postponement was created after the storage change, and a Player opens their team's invitation link after the migration ended
- **THEN** the join page opens as before

#### Scenario: A Postponement nobody opened

- **WHEN** a Postponement from before the storage change was not opened before the migration ended, and someone opens one of its links afterwards
- **THEN** the answer is HTTP status 404 with the message "Session not found" ("Sitzung nicht gefunden")

## REMOVED Requirements

### Requirement: Postponements stored before this change keep working

**Reason**: The migration of old Postponements ends. Those that nobody opened are deleted (user decision, 2026-12-25), so "No link SHALL break" no longer holds for them. The lasting part of the promise moves to "A Postponement survives a change of its storage".

**Migration**: Open a Postponement once before the release to keep it. The suffix that two Players of one name received when their Postponement moved stays; unique names in new rosters are covered by "Player names are unique within a team".
