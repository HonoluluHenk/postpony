## Purpose

The Postponement is the core entity of PostPony: one postponed Match, from creation as a Draft to a locked Confirmed new date, carrying its two teams, identities, passwords, Players, Venues, Proposed Dates and Votes. This capability defines the entity's shape, its Status lifecycle, and the invariants that every operation on it must preserve, including the lock a Confirmed Postponement carries until it is reopened (ADR-0030).

## Requirements

### Requirement: A Postponement captures one match with its two teams and original time

A Postponement SHALL permanently bind exactly one Match: its original start (`originalMatchDateTime`), its typed `homeTeam` and `guestTeam`, and — when scraped — the click-tt Team Identities of both sides. A Postponement SHALL NOT be re-pointed at a different Match after creation. When click-tt shows the Match without a time, the original start SHALL be stored as the date alone, never as a made-up midnight.

#### Scenario: Creation binds the scraped Match

- **WHEN** an Organizer creates a Postponement from a scraped Match
- **THEN** the Postponement stores the original match date and time and the home and guest team names
- **AND** the home and guest team identities are stored on it
- **AND** there is no operation that later changes any of these values

#### Scenario: A Match without a time

- **WHEN** the scraped Match has no time set on click-tt
- **THEN** the Postponement stores the original match date without a time
- **AND** every page that shows the original date shows the date alone, with no "00:00" or "12:00 AM"

#### Scenario: A Postponement without team identities

- **WHEN** a Postponement is created without scraping a Match
- **THEN** the teams and original match date/time are absent
- **AND** the Postponement has no clash data (a Match without team identities cannot clash)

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

### Requirement: A Postponement is a plain serializable object

The Postponement and all its nested entities (Players, Venues, Proposed Dates, Votes) SHALL be plain, serializable objects. A Postponement that is saved and read back SHALL carry every nested entity, flag and value unchanged.

#### Scenario: Storage round-trip

- **WHEN** a Postponement is saved to the session store and read back
- **THEN** all nested arrays and flags round-trip losslessly

#### Scenario: Optional values stay absent

- **WHEN** a Postponement without team identities, without an original match time and with a Proposed Date that has no Venue Occupancy Limit is saved and read back
- **THEN** each of those values is still absent, not empty or zero

### Requirement: Postponement lifecycle states

A Postponement SHALL be in exactly one Status: `Draft`, `Voting`, or `Confirmed`. A new Postponement is a `Draft`. It enters `Voting` when the first Proposed Date is added, and again when reopened. It returns to `Draft` when the last Proposed Date of a `Voting` Postponement is deleted (ADR-0030). It enters `Confirmed` when the Organizer locks a Proposed Date. Reopen returns it to `Voting` and increments `reopenCount`, keeping the confirmed date as history.

#### Scenario: Draft to Voting

- **WHEN** the Organizer adds the first Proposed Date to a Draft Postponement
- **THEN** the Status becomes `Voting`

#### Scenario: Voting back to Draft

- **WHEN** the Organizer deletes the last Proposed Date of a Voting Postponement
- **THEN** the Status becomes `Draft`

#### Scenario: Confirm locks a date

- **WHEN** the Organizer confirms a valid Proposed Date
- **THEN** the Status becomes `Confirmed`
- **AND** `confirmedProposedDateId` points at the locked date

#### Scenario: Reopen returns to Voting

- **WHEN** the Organizer reopens a Confirmed Postponement
- **THEN** the Status returns to `Voting`
- **AND** `reopenCount` is incremented
- **AND** the previously confirmed date, its Votes, and flags are preserved as history

### Requirement: A Confirmed Postponement is locked until reopened

While a Postponement is `Confirmed`, the system SHALL refuse every change to its Proposed Dates and Players, from either captain: creating a Proposed Date, hiding, showing or deleting one, adding or removing a Player, changing Opponent Votable or Accepted, and re-checking schedules. A refused request SHALL answer with HTTP status 409 and SHALL leave the Postponement unchanged. Hiding a control is not enough: the server MUST refuse a stale tab or a hand-made request too (ADR-0030).

#### Scenario: Organizer changes a Confirmed Postponement from a stale tab

- **WHEN** a tab that still shows the Voting view hides, shows or deletes a Proposed Date, or adds a Player, on a Postponement that is Confirmed
- **THEN** the request is refused with HTTP status 409
- **AND** the Organizer is told to reopen the Postponement to change Proposed Dates or Players
- **AND** nothing is saved

#### Scenario: Opponent Captain changes a Confirmed Postponement

- **WHEN** the Opponent Captain adds or removes a Player, changes Opponent Votable or Accepted, or triggers a schedule re-check on a Confirmed Postponement
- **THEN** the request is refused with HTTP status 409 and a message that does not suggest reopening, since they cannot reopen
- **AND** nothing is saved and no schedule is fetched

#### Scenario: Reopen lifts the lock

- **WHEN** the Organizer reopens a Confirmed Postponement
- **THEN** Proposed Dates and Players can be changed again

### Requirement: Dual-password security

A Postponement SHALL carry four generated secrets under a dual-password model (ADR-0002/0025): an organizerCaptain password granting full edit access, an opponentCaptain password granting scoped access to the opponent team, and one Player Password per team (home, away) granting vote access to that team's Players. All four SHALL be generated at creation and stored hashed. There SHALL be no account system and no recovery.

#### Scenario: Passwords generated at creation

- **WHEN** a Postponement is created
- **THEN** all four password hashes exist
- **AND** the organizerCaptain password plaintext is not persisted

#### Scenario: The Organizer page needs the organizerCaptain password

- **WHEN** someone opens the Organizer page's address without the organizerCaptain password
- **THEN** the request is refused as forbidden

### Requirement: Share-link plaintexts are retained

The plaintexts of the opponentCaptain password and of both Player Passwords SHALL be persisted on the Postponement, so that the Opponent Captain link and each team's player invitation link can be rendered on every visit.

#### Scenario: Share links render on a later visit

- **WHEN** a captain returns to their page days after creation
- **THEN** the page still renders the links to share, each carrying its password

### Requirement: No pointless edits

There SHALL be no operation to change a Postponement's identity, its bound Match, its club, or to delete it wholesale; edit and join operations act on the entity's parts (Players, Proposed Dates, Votes, flags).

#### Scenario: Identity is fixed at creation

- **WHEN** a Postponement exists
- **THEN** no handler exposes an operation to change its id or its bound Match

### Requirement: Player names are unique within a team

A team SHALL NOT hold two Players whose names differ only in letter case. The two teams of a Postponement MAY each hold a Player with the same name. When a roster arrives with the same name more than once, every Player SHALL be kept and the second and later ones SHALL get a numeric suffix: "Anna", "Anna (2)", "Anna (3)", skipping a number that is already taken.

#### Scenario: A scraped roster repeats a name

- **WHEN** a Postponement is created from a Match whose scraped home roster lists "Anna Meier" twice
- **THEN** the home team holds the Players "Anna Meier" and "Anna Meier (2)"

#### Scenario: The same name on both teams

- **WHEN** the home team holds a Player "Luca" and a captain adds "Luca" to the away team
- **THEN** the Player is added

#### Scenario: The suffix is already taken

- **WHEN** a roster arrives with "Anna", "anna" and "Anna (2)"
- **THEN** the team holds "Anna", "Anna (2)" and "anna (3)"

### Requirement: A team's Players are listed by name

Wherever a Postponement's page lists a team's Players (a roster, the join page's name list, the vote dots, the columns of "Votes by player"), the Players SHALL be in alphabetical order of their names, ignoring letter case, with a letter carrying a diacritic sorted with its base letter and digits sorted by value. A partial page update SHALL show the same order as a full load of the page.

#### Scenario: A new Player takes their place in the alphabet

- **WHEN** a captain adds "Bruno" to a roster that lists "Anna" and "Carla"
- **THEN** the updated roster reads "Anna", "Bruno", "Carla", without a reload
- **AND** the roster reads the same after a reload

#### Scenario: Umlauts and case

- **WHEN** a team holds "Zoe", "Ägidius" and "bea"
- **THEN** the team is listed as "Ägidius", "bea", "Zoe"

#### Scenario: Vote dots follow the roster

- **WHEN** the Organizer opens the vote dots of a Proposed Date
- **THEN** the Players are listed in the same order as in their roster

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
