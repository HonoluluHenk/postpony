## Purpose

The opponent page is the scoped control surface for the Opponent Captain, the captain of the team that is not the Organizer's. While the Postponement is in Voting they manage their own team's roster, turn their team's per-date Votable off, mark dates Accepted, share their own team's player invitation link, and trigger a schedule re-check that refreshes only their side's Clashes. Once Confirmed the page leads with the result, as the Organizer page does, and offers nothing that would change it.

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

### Requirement: Opponent-triggered refresh of own side

While the Postponement is not `Confirmed`, the opponent page SHALL allow the Opponent Captain to trigger a schedule re-check that refreshes only their own side's Clash lines; when the Opponent Captain's team is the home side, the refresh SHALL also update Venue Occupancy for the checked dates. Once Confirmed the re-check SHALL be neither offered nor run.

#### Scenario: Refresh from the opponent page

- **WHEN** the Opponent Captain triggers a schedule re-check
- **THEN** only their own team's Clash lines are refreshed
- **AND** Venue Occupancy is refreshed as well when their team is the home side
- **AND** the organizer-controlled `votable` flag is not changed by that refresh, even when Venue Occupancy reaches its limit

#### Scenario: Refresh failure never blocks saving

- **WHEN** a schedule re-check fails and a Proposed Date has clash data
- **THEN** the Proposed Dates keep their last clash data and no Check Time moves
- **AND** the page says it could not refresh and is showing the previous results

#### Scenario: Failed re-check without earlier results

- **WHEN** a schedule re-check fails and no Proposed Date has clash data
- **THEN** an alert says 'Schedule check failed. Try again with "Refresh schedule check".'

#### Scenario: Home club's schedule cannot be fetched

- **WHEN** the Opponent Captain's team is the home side and the re-check fetches the team's schedule but not the home club's schedule
- **THEN** their team's Clash lines are refreshed and the page says "Schedule check refreshed"
- **AND** the Venue Occupancy counts stay what they were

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

### Requirement: The re-check tooltip names the own side's Check Time

The tooltip of the opponent page's "Refresh schedule check" SHALL say "Re-check your team's schedule on click-tt.ch." and end with the Check Time of the Opponent Captain's own team's schedule, as "Last checked: " followed by the date and time in the page's date format and Swiss time. Without that Check Time the tooltip SHALL have no such sentence. The page SHALL show the Check Time nowhere else.

#### Scenario: After the Opponent Captain's re-check

- **WHEN** the Opponent Captain re-checks on Tuesday 22 December 2026 at 14:05 Swiss time and the page is shown in English
- **THEN** the tooltip ends with "Last checked: Tu December 22 2:05 PM 2026."

#### Scenario: Only the Organizer has checked

- **WHEN** the Organizer's check was the last one to fetch the Opponent Captain's team schedule
- **THEN** the tooltip names the time of that check

#### Scenario: Own side never checked

- **WHEN** the Opponent Captain's team schedule was never fetched
- **THEN** the tooltip reads "Re-check your team's schedule on click-tt.ch.", without "Last checked"

### Requirement: The Check Time reaches keyboard and screen reader users on the opponent page

The "Last checked" sentence SHALL be part of the accessible description of "Refresh schedule check", in the first page load and in every partial update. After a re-check the focus SHALL stay on the button.

#### Scenario: Focus after a re-check

- **WHEN** the Opponent Captain re-checks with the keyboard
- **THEN** "Refresh schedule check" still has the focus and is still on the screen
- **AND** its description names the new Check Time

### Requirement: Opponent sees both teams' Clashes

The opponent page SHALL show the team schedule result of both teams on each Proposed Date (ADR-0026, amended 2026-12-22), in the same chip and popup as the Organizer page (clash-check), in Voting and in the Confirmed history alike. It SHALL show no Venue Occupancy chip.

#### Scenario: Clash of the Organizer's team

- **WHEN** only the Organizer's team has a Clash on a date
- **THEN** the opponent page shows "1 clash", and the popup names that team and its Match

#### Scenario: Neither team has a Clash

- **WHEN** a schedule check found no Clash for either team on a date
- **THEN** the opponent page shows a "No other matches" chip for that date

#### Scenario: Never checked

- **WHEN** a date has no team schedule result
- **THEN** the opponent page shows "Schedule not checked"

#### Scenario: German chip on a phone

- **WHEN** the German chip "3 Überschneidungen" is shown at 390 px width and opened
- **THEN** the chip and its popup stay inside the page and the page does not scroll horizontally

### Requirement: Add player refuses a name already on the team

In "Your team roster", adding a name that a Player of the Opponent Captain's team already carries, ignoring letter case and surrounding spaces, SHALL be refused with HTTP status 400 and the message "Player name is already on this team" ("Spielername ist schon in der Mannschaft"). The message SHALL appear and be announced like the blank-name message, and the entered name SHALL stay in the field.

#### Scenario: Same name in another letter case

- **WHEN** the roster holds "Luca Rossi" and the Opponent Captain adds "LUCA ROSSI"
- **THEN** no Player is added
- **AND** the form says "Player name is already on this team" and the field still holds "LUCA ROSSI"

#### Scenario: Shown at the field

- **WHEN** the form shows the message
- **THEN** the name field is marked invalid and described by the message
- **AND** focus stays on the control used, the name field or "Add player"
- **AND** the automated accessibility check passes

#### Scenario: A stale tab after the confirmation

- **WHEN** the Postponement is Confirmed and a stale tab adds a name already on the team
- **THEN** the page shows the alert "The postponement is confirmed: you can no longer change proposed dates or players." ("Die Verschiebung ist bestätigt: Du kannst Termine oder Spieler nicht mehr ändern.")
- **AND** the alert is in view without scrolling, next to the control used
- **AND** the rest of the page is unchanged

#### Scenario: A name of the other team

- **WHEN** the Organizer's team holds "Anna Meier" and the Opponent Captain adds "Anna Meier"
- **THEN** the Player appears in the Opponent Captain's roster
