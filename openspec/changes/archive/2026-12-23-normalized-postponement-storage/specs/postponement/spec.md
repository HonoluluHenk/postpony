# Spec Delta

## MODIFIED Requirements

### Requirement: A Postponement is a plain serializable object

The Postponement and all its nested entities (Players, Venues, Proposed Dates, Votes) SHALL be plain, serializable objects. A Postponement that is saved and read back SHALL carry every nested entity, flag and value unchanged.

#### Scenario: Storage round-trip

- **WHEN** a Postponement is saved to the session store and read back
- **THEN** all nested arrays and flags round-trip losslessly

#### Scenario: Optional values stay absent

- **WHEN** a Postponement without team identities, without an original match time and with a Proposed Date that has no Venue Occupancy Limit is saved and read back
- **THEN** each of those values is still absent, not empty or zero

## ADDED Requirements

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

### Requirement: Postponements stored before this change keep working

Every Postponement that existed before this change SHALL open under its existing links, with its Players, Venues, Proposed Dates, Votes, flags and Status as they were. No link SHALL break and no captain or Player SHALL have to do anything.

#### Scenario: An Organizer returns to an existing Postponement

- **WHEN** an Organizer opens the bookmarked link of a Postponement created before this change
- **THEN** the page shows the same Status, Proposed Dates and Votes as before
- **AND** the sharing links carry the same passwords

#### Scenario: An existing Postponement holds two Players with one name

- **WHEN** a Postponement created before this change holds two home Players named "Anna", each with Votes
- **THEN** it opens with the Players "Anna" and "Anna (2)"
- **AND** each keeps their own Votes
