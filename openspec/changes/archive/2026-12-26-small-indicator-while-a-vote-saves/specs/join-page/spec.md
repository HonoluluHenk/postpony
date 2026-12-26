# Spec Delta

## ADDED Requirements

### Requirement: A small indicator shows while a Vote saves

When saving a Vote or "Set all" takes longer than a moment, "Saving…" SHALL show in the bar at the bottom of the screen, where "Votes saved" then appears. The page SHALL NOT be faded, nothing on it SHALL move, and the indicator SHALL NOT cover the vote option in use. A link followed from the page SHALL show the loading spinner of the other pages.

#### Scenario: A slow save

- **WHEN** a Participant selects a vote option and the save takes a while
- **THEN** "Saving…" shows at the bottom of the screen, the page is not faded, and every vote option is where it was before

#### Scenario: Leaving during a save

- **WHEN** a Participant follows a link to another page of the app while a save is running
- **THEN** the loading spinner of the other pages shows until the new page is there

### Requirement: The saving indicator ends with the save

"Saving…" SHALL go away however the save ends, and SHALL stay while a newer choice replaces a running save. It SHALL NOT be announced; the result of the save is. It SHALL NOT turn when the Participant prefers reduced motion.

#### Scenario: A save that fails

- **WHEN** a save is refused, loses its connection or gets no answer in time
- **THEN** "Saving…" goes away

#### Scenario: A newer choice during a save

- **WHEN** a Participant makes another choice while a save is running
- **THEN** "Saving…" stays until the newer save has ended

#### Scenario: Reduced motion

- **WHEN** a Participant who prefers reduced motion saves a Vote
- **THEN** "Saving…" shows and nothing in it moves
