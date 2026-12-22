## Purpose

The opponent page is the scoped control surface for the Opponent Captain, the captain of the team that is not the Organizer's. While the Postponement is in Voting they manage their own team's roster, turn their team's per-date Votable off, mark dates Accepted, share their own team's player invitation link, and trigger a schedule re-check that refreshes only their side's Clash lines. Once Confirmed the page leads with the result, as the Organizer page does, and offers nothing that would change it.

## Requirements

### Requirement: Opponent captain has scoped rights

The Opponent Captain SHALL authenticate with the opponentCaptain password and SHALL get edit rights over their own team only: adding and removing their team's Players, turning a Proposed Date's Opponent Votable off, and marking dates Accepted. The Opponent Captain SHALL NOT be able to propose dates, hide or show a date for both teams, or confirm a date. These rights apply while the Postponement is not `Confirmed` (see postponement, the Confirmed lock).

#### Scenario: Opponent edits own team only

- **WHEN** the Opponent Captain acts on the opponent page
- **THEN** their changes are limited to their own team's Players, Opponent Votable, and Accepted
- **AND** proposing dates, the Organizer's Hide and Show, and confirmation are not offered

#### Scenario: Wrong password on the opponent page

- **WHEN** someone accesses opponent-scoped actions without the opponentCaptain password
- **THEN** the actions are refused

### Requirement: Voting view of the opponent page

While the Postponement is not `Confirmed`, the opponent page SHALL show, in this order: the team name as the page's `h1`, "How it works", the Status, the roster section, and the Proposed Dates. Each date row SHALL show the date in the Organizer page's date-row format (year included, on phones too), the team's tally as text, the schedule chips, and the two toggles "Votable" and "Accepted". A sort control (date or availability) SHALL be offered once there is more than one date.

#### Scenario: Toggles are named for their date

- **WHEN** a screen-reader user reaches a date's toggles
- **THEN** the Accepted toggle's accessible name starts with its visible label "Accepted" and names the date
- **AND** the Votable toggle's accessible name names the date too

#### Scenario: No dates yet

- **WHEN** the opponent page is opened before any Proposed Date exists
- **THEN** it says that no dates have been proposed yet

#### Scenario: Sorting survives a change

- **WHEN** the Opponent Captain sorts by availability and then toggles a date
- **THEN** the list stays sorted by availability

### Requirement: Roster management

The roster section ("Your team roster") SHALL list the Opponent Captain's team's Players, each with a "Remove" text button named for the Player, an "Add player" form with a visible field label, and the team's player invitation link. Removing a Player SHALL delete their Votes. A blank or whitespace-only name SHALL be refused. The section SHALL NOT be rendered once Confirmed.

#### Scenario: Adding a Player

- **WHEN** the Opponent Captain enters a name and chooses "Add player"
- **THEN** the Player appears in the roster

#### Scenario: Blank name

- **WHEN** the Opponent Captain submits an empty or whitespace-only name
- **THEN** no Player is added and the form says the player name is required

#### Scenario: Removing a Player

- **WHEN** the Opponent Captain removes a Player who has voted
- **THEN** the Player and their Votes are gone

### Requirement: Own-team invitation link

The opponent page SHALL share only the Opponent Captain's team's player invitation link (carrying that team's Player Password, ADR-0013), with a copy button, so the Opponent Captain invites only their own Players. In Voting the link sits in the roster section; once Confirmed it sits in a "Sharing links" section, named for whom it is for ("My team invitation link (Thun)") with a copy button named after the link.

#### Scenario: Opponent shares their link

- **WHEN** the Opponent Captain copies the invitation link from the opponent page
- **THEN** the link uses their own team's Player Password

#### Scenario: Link stays available once Confirmed

- **WHEN** the Postponement is Confirmed
- **THEN** the opponent page still offers the team's invitation link, under "Sharing links"

### Requirement: Opponent sees own team's clash lines

The opponent page SHALL show only the Opponent Captain's team's Clash chips on each Proposed Date — never the Organizer team's — in the Organizer page's wording, naming the side ("Team schedule clash (away): 1:00 PM vs Bern"). It SHALL show a neutral "No other games" chip when that side is checked and clean, in Voting and in the Confirmed history alike. A date without check data SHALL show no schedule chip.

#### Scenario: Own clashes only

- **WHEN** the Opponent Captain views a Proposed Date on the opponent page
- **THEN** they see only their own team's Clash chips, each saying it is a team schedule clash and naming their side
- **AND** the Organizer team's Clashes are never shown there

#### Scenario: Clean opponent side

- **WHEN** a schedule check found no Match for the Opponent Captain's team on a date
- **THEN** the opponent page shows a "No other games" chip for that date

#### Scenario: Clash with a Match without a time

- **WHEN** the clashing Match of the Opponent Captain's team has no time
- **THEN** its chip reads like "Team schedule clash (away): vs Solothurn, time not set"

#### Scenario: German chip on a phone

- **WHEN** a German Clash chip is shown at 390 px width
- **THEN** it wraps inside its row and the page does not scroll horizontally

### Requirement: Opponent-triggered refresh of own side

While the Postponement is not `Confirmed`, the opponent page SHALL allow the Opponent Captain to trigger a schedule re-check that refreshes only their own side's Clash lines; when the Opponent Captain's team is the home side, the refresh SHALL also update Venue Occupancy for the checked dates. Once Confirmed the re-check SHALL be neither offered nor run.

#### Scenario: Refresh from the opponent page

- **WHEN** the Opponent Captain triggers a schedule re-check
- **THEN** only their own team's Clash lines are refreshed
- **AND** Venue Occupancy is refreshed as well when their team is the home side
- **AND** the organizer-controlled `votable` flag is not changed by that refresh, even when Venue Occupancy reaches its limit

#### Scenario: Refresh failure never blocks saving

- **WHEN** a schedule check fails transiently
- **THEN** the Proposed Dates keep their last clash data and the Postponement carries `clashDataStale` until the next successful check

#### Scenario: Refresh once Confirmed

- **WHEN** a stale tab triggers the re-check on a Confirmed Postponement
- **THEN** the request is refused, no schedule is fetched and nothing is saved

### Requirement: "How it works" on the opponent page

The opponent page SHALL show "How it works" as a native disclosure: open by default with the Opponent Captain's four steps while the Postponement is not `Confirmed`, and closed once Confirmed, where a single note replaces the steps ("The organizer has confirmed a date. Voting and the roster are closed."). The Opponent Captain's own open or closed choice SHALL be remembered in the browser and SHALL win over the default.

#### Scenario: Remembered choice

- **WHEN** the Opponent Captain closes "How it works" and reloads the page
- **THEN** it stays closed

#### Scenario: Confirmed

- **WHEN** the Postponement is Confirmed
- **THEN** "How it works" is closed and holds the confirmed note instead of the Voting steps

### Requirement: Roster step is optional on the opponent page

The first of the Opponent Captain's steps in "How it works" SHALL say that maintaining the roster is optional, because Players can add themselves via the invitation link, and SHALL still point to the roster section for adding or removing Players.

#### Scenario: Roster step reads optional

- **WHEN** the Opponent Captain reads "How it works" during Voting
- **THEN** the first step is marked optional and says Players can add themselves via the invitation link
- **AND** it names the roster section as the place to add or remove Players

### Requirement: Confirmed head of the opponent page

Once `Confirmed`, the opponent page SHALL lead with the result in the Organizer page's head: the confirmed date as the `h1`, the match-up beneath, the confirmed date's Venue (full name and address), the Opponent Captain's team's Votes on that date by name (always in view), and a meta line with "Originally" and the original date, the Status and the reopen count.

#### Scenario: The result leads

- **WHEN** the Opponent Captain opens the page of a Confirmed Postponement
- **THEN** the page's only `h1` is the confirmed date, with the match-up, the Venue and each Player's Vote visible without opening anything

### Requirement: Confirmed view of the opponent page

Once `Confirmed`, the opponent page SHALL offer the calendar export as its only filled button, the team's invitation link, and the other Proposed Dates as history. The roster section, the Votable and Accepted toggles, the schedule re-check and the sort control SHALL NOT be rendered.

#### Scenario: Nothing to change

- **WHEN** the Opponent Captain views the Confirmed page
- **THEN** there is no roster heading, no "Add player", no "Remove", no toggle and no "Refresh schedule check"
- **AND** the calendar export is the only filled button

#### Scenario: Other Proposed Dates are history

- **WHEN** other Proposed Dates exist besides the confirmed one
- **THEN** they sit in a closed "Other proposed dates" disclosure, in date order, with their chips and tallies but without toggles
- **AND** the confirmed date is not repeated there

### Requirement: The opponent page follows a Status change made elsewhere

When the Organizer confirms or reopens in another tab, the opponent page's next partial update SHALL re-render its head, its Status and its "How it works" for the new Status, so the page never keeps a head that contradicts the Status. Every element such an update renders SHALL also exist in the initial render.

#### Scenario: Stale tab after a confirm

- **WHEN** the opponent page was opened during Voting, the Organizer then confirms, and the Opponent Captain sorts the list
- **THEN** the page shows the confirmed date as its heading and the confirmed note instead of the Voting steps
