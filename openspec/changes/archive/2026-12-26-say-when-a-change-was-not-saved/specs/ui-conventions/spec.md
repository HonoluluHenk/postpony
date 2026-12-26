## ADDED Requirements

### Requirement: A change without an answer says that it was not saved

When a change gets no answer within 60 seconds or cannot reach the server, the page's error area SHALL show an alert in the page's language: "Your change was not saved. Check your connection and try again." The rest of the page SHALL stay as it was, and focus SHALL stay in place. An open dialog SHALL close. The next successful change SHALL remove the alert. A change that a newer one replaced, and one that ends because the user leaves the page, SHALL show no alert.

#### Scenario: Connection lost on a captain page

- **WHEN** the connection is lost while the Organizer hides a Proposed Date
- **THEN** the alert is shown and announced, and the date is still offered with "Hide"

#### Scenario: Connection lost while deleting

- **WHEN** the connection is lost after the Organizer confirms the deletion of a Proposed Date
- **THEN** the dialog closes, the alert is shown and announced, and focus is on that date's "Delete"

#### Scenario: Connection lost during a Vote

- **WHEN** a Participant changes a Vote and the connection is lost
- **THEN** the alert is shown, "Votes saved" from an earlier save is gone, and the option they chose is still selected

#### Scenario: Connection lost during "Set all"

- **WHEN** a Participant chooses "Set all: No" on a scrolled page and the connection is lost
- **THEN** the alert is in view and covers none of the "Set all" buttons

#### Scenario: Trying again

- **WHEN** the Participant chooses the same or another option after that, and the save succeeds
- **THEN** the Vote is saved, "Votes saved" is shown and the alert is gone

#### Scenario: No answer in time

- **WHEN** the server does not answer a change within 60 seconds
- **THEN** the same alert is shown

#### Scenario: A newer choice replaces a running save

- **WHEN** a Participant chooses another option while a save is running
- **THEN** no alert is shown for the replaced save
