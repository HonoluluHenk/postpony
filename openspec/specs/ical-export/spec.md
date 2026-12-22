## Purpose

iCal Export provides an RFC 5545 calendar feed of a Postponement: its votable Proposed Dates while voting, and the confirmed date alone once Confirmed. Each of the three roles has its own endpoint (edit, join, opponent). Calendar entries get forwarded, so every feed links to the join page of the team it was exported for and never to a password-protected page. The join endpoint's feed adds per-date one-click vote links while voting.

## Requirements

### Requirement: One feed per role

The system SHALL expose the iCal Export at three endpoints, each answering a valid RFC 5545 feed as a downloadable `.ics` file: the edit endpoint for the Organizer, the join endpoint for a team's Participants, and the opponent endpoint for the Opponent Captain.

#### Scenario: Export from the Organizer page

- **WHEN** the Organizer requests the feed from the edit endpoint
- **THEN** the response is a valid RFC 5545 feed, offered as a file download

#### Scenario: Export from the vote page

- **WHEN** a Participant requests the feed from the join endpoint with their team's Player Password
- **THEN** the response is a valid RFC 5545 feed of the dates their team is polled on

#### Scenario: Export from the opponent page

- **WHEN** the Opponent Captain requests the feed from the opponent endpoint of a Confirmed Postponement
- **THEN** the response is a valid RFC 5545 feed holding the confirmed date

### Requirement: Access to each endpoint

The join endpoint SHALL require the team's Player Password and SHALL refuse a wrong or missing one, an unknown Postponement and an invalid team. The opponent endpoint SHALL require the opponentCaptain password and SHALL exist only once Confirmed with a confirmed date that is still votable. The edit endpoint SHALL stay reachable without a password; that the Postponement id alone thus yields the Organizer team's Player Password is an accepted risk.

#### Scenario: Join endpoint with a bad token

- **WHEN** the join endpoint is requested with a wrong or missing Player Password
- **THEN** the request is refused as forbidden

#### Scenario: Unknown Postponement

- **WHEN** any of the three endpoints is requested for an unknown Postponement id
- **THEN** the answer is not found

#### Scenario: Opponent endpoint without the password

- **WHEN** the opponent endpoint is requested without, or with a wrong, opponentCaptain password
- **THEN** the request is refused as forbidden

#### Scenario: Opponent endpoint before a date is confirmed

- **WHEN** the opponent endpoint is requested while the Postponement is not Confirmed
- **THEN** no file is served and the answer says the calendar export is available once a date is confirmed

### Requirement: Feed content follows the Status

Outside `Confirmed` a feed SHALL hold one event per votable Proposed Date, marked tentative. Once `Confirmed` every feed SHALL hold only the confirmed date, marked confirmed. After a reopen the formerly confirmed date SHALL export as tentative again. Each event SHALL carry its start, an end two hours later, and the Venue's full name and address as its location when the Venue is known.

#### Scenario: Voting

- **WHEN** a feed is requested while the Postponement is Voting
- **THEN** it holds one tentative event per votable Proposed Date and none for a hidden date

#### Scenario: Confirmed

- **WHEN** a feed is requested from any endpoint once the Postponement is Confirmed
- **THEN** it holds exactly one event, the confirmed date, marked confirmed

#### Scenario: After a reopen

- **WHEN** the Organizer reopens and a feed is requested
- **THEN** the formerly confirmed date is one of the tentative events

### Requirement: Feeds link to the team's join page

Every feed SHALL link to the join page of the team it was exported for: the Organizer's team from the edit endpoint, the Participant's team from the join endpoint, the Opponent Captain's team from the opponent endpoint. No feed SHALL contain a link to the Organizer page or the opponent page, in its plain-text or its HTML description.

#### Scenario: Organizer's feed

- **WHEN** the Organizer forwards a calendar entry from their feed
- **THEN** its link opens the Organizer team's join page
- **AND** the file contains no link to the Organizer page

#### Scenario: Opponent Captain's feed

- **WHEN** the Opponent Captain opens the link in their feed's event
- **THEN** it opens the join page of the Opponent Captain's team, not the opponent page

### Requirement: Per-date vote links

Outside `Confirmed`, each event of the join endpoint's feed SHALL carry links to open the poll and to vote Yes, If necessary or No on that specific date. When the request names a Participant of that team the links SHALL be personalized for them; a missing or unknown Participant SHALL degrade to unpersonalized links. Once Confirmed the feed SHALL carry no vote links. The feeds of the edit and opponent endpoints SHALL never carry vote links.

#### Scenario: Voting from the calendar

- **WHEN** a Participant follows the "If necessary" link of an event in their personalized feed
- **THEN** their Vote on that date is recorded as IfNecessary

#### Scenario: Link without a Participant

- **WHEN** someone follows a vote link that names no Participant
- **THEN** they are asked who they are first, and the Vote is recorded once they have picked

#### Scenario: No vote links once Confirmed

- **WHEN** the join endpoint's feed is requested for a Confirmed Postponement
- **THEN** its single event carries no vote links

### Requirement: Feed text is in the downloader's Locale

The event title SHALL name the two teams ("Postponement: Thun vs Ostermundigen" / "Verschiebung: Thun gegen Ostermundigen") and the first description line SHALL give the original date, both in the Locale of the request that downloaded the feed.

#### Scenario: German download

- **WHEN** the feed is requested with the Locale de-CH
- **THEN** the event title is "Verschiebung: Thun gegen Ostermundigen" and the description's first line starts with "Ursprünglicher Termin:"

### Requirement: The export is offered only when it holds an event

A page SHALL link to its feed only when the feed would hold at least one event: on the Organizer page and the vote page while at least one Proposed Date is votable, and in the Confirmed views of the Organizer page, the opponent page and the join page while the confirmed date is still votable.

#### Scenario: No Proposed Dates

- **WHEN** the Organizer page has no votable Proposed Date
- **THEN** no export link is shown

#### Scenario: Confirmed view

- **WHEN** a Postponement is Confirmed and its confirmed date is votable
- **THEN** the Organizer page, the opponent page and the join page each offer the export as their one filled button
