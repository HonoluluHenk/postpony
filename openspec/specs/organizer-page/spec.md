## Purpose

The Organizer page is the Organizer's one bookmarked page for a Postponement. It keeps one address and shows what the current Status needs: proposing dates in Draft, checking Votes and confirming in Voting, and the result in Confirmed (ADR-0030). This capability defines what the page shows in each Status and how its controls behave; the domain rules behind them live in postponement, proposed-dates, voting and clash-check, and the rules every page shares in ui-conventions.

## Requirements

### Requirement: One page, rendered by Status

The Organizer page SHALL keep one address for the whole life of a Postponement and SHALL render only what the current Status can use. A change of Status caused by an action on the page SHALL switch the view without a reload, the page head included. Everything a partial update renders SHALL also exist in the initial render of that Status.

#### Scenario: The bookmarked link works in every Status

- **WHEN** the Organizer opens their bookmarked link while the Postponement is Draft, Voting or Confirmed
- **THEN** the same address shows the view of that Status

#### Scenario: First date switches to the Voting view

- **WHEN** the Organizer adds the first Proposed Date, by the generator or the single-date form
- **THEN** the page shows the Voting view without a reload and "How it works" closes

#### Scenario: Last date switches back to the Draft view

- **WHEN** the Organizer deletes the last Proposed Date
- **THEN** the page shows the Draft view without a reload

### Requirement: Page head

The page head SHALL hold the page's only `h1`, the match-up ("Home vs Guest"), and one meta line beneath it with the Match's original date, the Status ("Status: Voting") and, after a reopen, the reopen count ("Times reopened: 1"). The browser tab title SHALL name the Match as well.

#### Scenario: Head in Voting

- **WHEN** the Organizer opens a Voting Postponement
- **THEN** the `h1` is the match-up and the line beneath shows the original date and "Status: Voting"

#### Scenario: Head after a reopen

- **WHEN** the Postponement has been reopened once
- **THEN** the meta line also shows "Times reopened: 1"

### Requirement: Bookmark line

Under the head the page SHALL show one line that reminds the Organizer to bookmark the page ("Bookmark this page. It is the only way back to this postponement."), followed by a link to the page named "My organizer link" and a button that copies the page address. The line SHALL have no box and no heading and SHALL be shown in every Status, except in a Draft whose Planning Window has ended.

#### Scenario: Copying the link later

- **WHEN** the Organizer opens the page in Confirmed
- **THEN** the bookmark line and its copy button are still there

### Requirement: "How it works"

The page SHALL show "How it works" as a native disclosure under the bookmark line, with the same five steps in every Status. The server SHALL render it open in Draft and closed in Voting and Confirmed. When the Organizer opens or closes it themselves, that choice SHALL be stored in the browser, one choice for all their Postponements, and SHALL win over the Status default on later visits and after partial updates. Without JavaScript the Status default applies.

#### Scenario: Default by Status

- **WHEN** an Organizer with no stored choice opens a Draft, and later the same Postponement in Voting
- **THEN** "How it works" is open in Draft and closed in Voting

#### Scenario: Stored choice wins

- **WHEN** the Organizer opens "How it works" in Voting and reloads the page
- **THEN** it is still open

#### Scenario: Only the Organizer's own toggle is stored

- **WHEN** the server renders "How it works" open in Draft and the Organizer never touches it
- **THEN** no choice is stored, and it is closed once the Postponement is in Voting

#### Scenario: Draft with an ended Planning Window

- **WHEN** the Organizer opens a Draft whose Planning Window has ended
- **THEN** "How it works" is not shown, since none of its steps can be done

### Requirement: Invite step says Players add themselves

The "How it works" step that invites the Organizer's team SHALL say that missing Players add themselves when they open the link, without pointing at a list the page may not show.

#### Scenario: Players add themselves

- **WHEN** the Organizer reads the step that invites their team
- **THEN** it says missing Players add themselves when they open the link

### Requirement: Draft view

In Draft the page SHALL have one job, proposing dates: a "Generate proposed dates" section with the Proposed Dates Generator, then an "Add one date" section with the single-date form. Sharing links, Players, Votes, the Proposed Dates list and its actions SHALL NOT be rendered. "Generate" SHALL be the only filled button.

#### Scenario: A new Postponement

- **WHEN** the Organizer lands on the page of a new Postponement
- **THEN** they see the generator and, below it, "Add one date"
- **AND** no sharing links, no Players section and no "Votes by player" exist on the page
- **AND** "Generate" is the one filled button

### Requirement: Order of the Voting view

In Voting the page SHALL show, in this order: head, bookmark line, "How it works", "Sharing links", the "Proposed dates" heading with "Add dates", the list actions, the sort control, the reason Confirm is unavailable, the Proposed Dates, "Votes by player", and "Players". A part with nothing to show SHALL be left out rather than shown empty.

#### Scenario: Twenty dates on a phone

- **WHEN** the Organizer opens a Voting Postponement with twenty Proposed Dates at 390 px width
- **THEN** the sharing links and "Add dates" are reachable above the list, without scrolling through it
- **AND** the page does not scroll horizontally

### Requirement: Sharing links

"Sharing links" SHALL hold exactly two links, each named for whom it is for and paired with a copy button named after its link: the Organizer's team's player invitation link ("My team invitation link (Thun)") and the Opponent Captain link ("Opponent captain link (Port)"). The other team's player invitation link SHALL NOT be shown. "My team" is the Organizer's team, which may be the home or the away side. The section SHALL be shown in Voting and Confirmed, never in Draft.

#### Scenario: Two named links

- **WHEN** the Organizer looks at "Sharing links"
- **THEN** they find their own team's invitation link and the Opponent Captain link, each with its own copy button
- **AND** no explanatory note and no third link

### Requirement: "Add dates"

Next to the "Proposed dates" heading the Voting view SHALL offer an "Add dates" button that discloses a panel under the heading with the generator and the single-date form, and closes it again. The button SHALL expose its expanded state, and opening the panel SHALL move focus to its first field. The panel SHALL stay open after a submission of either form, successful or not, and SHALL be closed after any other update.

#### Scenario: Opening with the keyboard

- **WHEN** the Organizer activates "Add dates" with the keyboard
- **THEN** the forms appear under the heading and focus is in the generator's From field

#### Scenario: Result stays visible

- **WHEN** the Organizer adds a date through the open panel
- **THEN** the panel is still open, shows "Proposed date added", and the new date appears in the list below

#### Scenario: Not in Confirmed

- **WHEN** the Postponement is Confirmed
- **THEN** there is no "Add dates" control and no date-creation form on the page

#### Scenario: Planning Window ended

- **WHEN** the Planning Window has ended
- **THEN** the "Add dates" button and its panel give way to the note defined in proposed-dates

### Requirement: List actions

Under the "Proposed dates" heading the Voting view SHALL offer, as secondary (bordered) buttons, "Export as calendar (.ics)" while at least one date is votable and "Refresh schedule check" while the Postponement can be checked and has dates. With more than one date it SHALL offer a sort control with the options Date and Availability; the chosen order SHALL survive later updates. Sorted by date, the rows SHALL be grouped under one heading per week.

#### Scenario: Sort is kept

- **WHEN** the Organizer sorts by availability and then hides a date
- **THEN** the list is still sorted by availability

#### Scenario: Failed refresh

- **WHEN** a schedule refresh fails, for whatever reason, and a Proposed Date has clash data
- **THEN** the page says it could not refresh and is showing the previous results

#### Scenario: Failed refresh without earlier results

- **WHEN** a schedule refresh fails, for whatever reason, and no Proposed Date has clash data
- **THEN** the page says 'Schedule check failed. Try again with "Refresh schedule check".'
- **AND** it does not say "Schedule check refreshed"

#### Scenario: Venue Occupancy count kept

- **WHEN** a schedule refresh fetches both team schedules but not the home club's schedule, and a Proposed Date keeps a Venue Occupancy count from an earlier check
- **THEN** the page says "Schedule check refreshed"
- **AND** an alert says "Couldn't refresh venue occupancy — the previous counts are kept."

### Requirement: Proposed Date row

Each Proposed Date SHALL be a card showing, in this order: the weekday, date, time and year, most prominent; the Venue; the Opponent Captain's answer as text ("Opponent captain: accepted", "… not accepted yet", or "… hidden" when they turned Opponent Votable off); the check chips defined in clash-check; the Organizer's team's vote dots; and the row's actions. The row SHALL also carry the full date as a heading for assistive technology.

#### Scenario: Scanning the list

- **WHEN** the Organizer looks at a row
- **THEN** the date and time stand out, followed by the Venue and whether the Opponent Captain has accepted the date

#### Scenario: Phone

- **WHEN** a row is shown at 390 px width
- **THEN** the full date, year included, and all its chips are visible without horizontal scrolling

### Requirement: Hide, Show and Delete

Each row in Voting SHALL offer "Hide" and "Delete" as text buttons, each named with its date for assistive technology. "Hide" takes the date out of voting and becomes "Show"; a date the Organizer hid SHALL be dimmed and marked "Hidden". A date only the Opponent Captain hid SHALL be dimmed without that mark. "Delete" SHALL ask first in a dialog that says the date's Votes will be removed. After Hide or Show, focus SHALL stay on that button and the page SHALL NOT scroll.

#### Scenario: Hide and Show

- **WHEN** the Organizer chooses "Hide" on a date
- **THEN** the row is dimmed and marked "Hidden", its button reads "Show", and the page announces "Date hidden"
- **AND** choosing "Show" brings the date back and announces "Date shown"

#### Scenario: Delete asks first

- **WHEN** the Organizer chooses "Delete" on a date
- **THEN** a dialog asks "Delete proposed date?" and says all Votes on it will be removed
- **AND** cancelling leaves the list untouched

### Requirement: Confirm

Every row in Voting SHALL carry "Confirm date", enabled only when the date is votable, Opponent Votable and Accepted. "Confirm date" SHALL be the only filled button of the Voting view: filled on each confirmable row, outlined while disabled. The reason Confirm is unavailable SHALL be stated once, above the list, only while at least one date cannot be confirmed; each disabled button SHALL be described by that sentence. The server-side eligibility rule of voting stays in force.

#### Scenario: Unaccepted date

- **WHEN** no date has been accepted by the Opponent Captain
- **THEN** every "Confirm date" is disabled and outlined
- **AND** one sentence above the list says a date can be confirmed once the opponent captain has accepted it and neither side has hidden it

#### Scenario: Reason disappears

- **WHEN** every Proposed Date is confirmable
- **THEN** the sentence above the list is gone

#### Scenario: Confirming

- **WHEN** the Organizer chooses "Confirm date" on an accepted date
- **THEN** the page shows the Confirmed view and focus is on the confirmed date, the page's `h1`

### Requirement: Own-team vote dots on a row

Each row SHALL show one dot per Player of the Organizer's team, marked by that Player's Vote, with the visible count "N/M voted" and a text alternative giving the counts per value. The dots line SHALL be a native disclosure that lists the Organizer's team's Players with their Vote on that date; a Player who never voted reads "No vote (not joined)". A team without Players SHALL show no dots.

#### Scenario: At a glance

- **WHEN** two of three Players of the Organizer's team voted on a date
- **THEN** the row shows three dots and "2/3 voted"

#### Scenario: Who voted what

- **WHEN** the Organizer activates the dots line with the keyboard
- **THEN** the Organizer's team's Players are listed with their Votes for that date, under the row

### Requirement: Votes by player

Below the Proposed Dates the page SHALL offer one closed "Votes by player" disclosure with one table per team, the Organizer's team first, each named by its team: rows are the Proposed Dates, columns the Players, each cell that Player's Vote as a dot with a text alternative. A Player who never voted SHALL be marked "(not joined)". A large table SHALL scroll inside its own region, never the page. A team without Players SHALL be left out, and the whole section when neither team has Players.

#### Scenario: Following one Player

- **WHEN** the Organizer opens "Votes by player"
- **THEN** they can read one Player's Votes across all dates in that Player's column, for both teams

#### Scenario: Phone

- **WHEN** the tables are open at 390 px width
- **THEN** the page does not scroll horizontally and the automated accessibility check passes

### Requirement: Players

At the bottom of the Voting view the page SHALL offer one closed "Players" disclosure with both teams' rosters, named after the teams, the Organizer's team first. Each roster SHALL have an "Add player" form with a visible field label and a secondary (bordered) button. After an add attempt the section SHALL stay open so the result is visible. A blank or whitespace-only name SHALL be refused. The Organizer page SHALL offer no way to remove a Player.

#### Scenario: Adding a missing Player

- **WHEN** the Organizer opens "Players", enters a name and chooses "Add player"
- **THEN** the Player appears in that team's roster and the section stays open

#### Scenario: Blank name

- **WHEN** the Organizer submits an empty or whitespace-only name
- **THEN** no Player is added and the form says the player name is required, in the page's language

### Requirement: Confirmed head

In Confirmed the head SHALL lead with the result, in this order: the confirmed date as the `h1`; the match-up; the confirmed date's Venue as one line with its full name and address, left out when the Venue is unknown; the Organizer's team's Votes on that date by name, one Player per line with the Vote as a dot and a word, always in view; then the meta line with "Originally" and the original date, the Status and the reopen count.

#### Scenario: The result is the heading

- **WHEN** the Organizer opens a Confirmed Postponement
- **THEN** the page's only `h1` is the confirmed date and the match-up is on the line beneath it

#### Scenario: Venue and Votes in view

- **WHEN** the Organizer looks at the Confirmed head
- **THEN** the Venue and each of their Players' Votes on the confirmed date are visible without opening anything

### Requirement: Confirmed view

In Confirmed the page SHALL offer the calendar export as its only filled button and "Reopen" as a secondary button, then "Sharing links", the other Proposed Dates and "Votes by player". It SHALL render no date-creation control, no "Players" section, no sort control, no schedule refresh and no row actions. A warning that a scheduled Match clashes with the confirmed date, when one applies, SHALL sit directly under the two buttons.

#### Scenario: What Confirmed offers

- **WHEN** the Organizer views the Confirmed page
- **THEN** "Export as calendar (.ics)" is the only filled button and "Reopen" is bordered
- **AND** there is no "Add dates", no "Players" section, no "Hide", no "Delete" and no "Confirm date"

#### Scenario: Other Proposed Dates are history

- **WHEN** other Proposed Dates exist besides the confirmed one
- **THEN** they sit in a closed "Other proposed dates" disclosure in date order, without the confirmed date
- **AND** an unaccepted row reads "Opponent captain: not accepted", without "yet"

#### Scenario: Only the confirmed date exists

- **WHEN** the confirmed date is the only Proposed Date
- **THEN** no "Other proposed dates" section is rendered

### Requirement: Reopen

"Reopen" SHALL return the page to the Voting view without a reload. The page SHALL announce "Postponement reopened" and the head SHALL show the reopen count. No row SHALL mark the formerly confirmed date.

#### Scenario: Reopening

- **WHEN** the Organizer chooses "Reopen" on a Confirmed Postponement
- **THEN** the Voting view is shown, with the match-up as the `h1` again and "Times reopened: 1" in the head
- **AND** the date-creation forms are available again

### Requirement: The refresh tooltip names the Check Time

The tooltip of "Refresh schedule check" SHALL say "Re-check both teams' schedules and the venue occupancy on click-tt.ch." and, once both team schedules have a Check Time, SHALL end with the oldest of the Postponement's Check Times, as "Last checked: " followed by the date and time in the page's date format and Swiss time. While a team schedule has no Check Time the tooltip SHALL have no such sentence. The page SHALL show the Check Time nowhere else.

#### Scenario: After the Organizer's check

- **WHEN** the Organizer's last successful check ran on Tuesday 22 December 2026 at 14:05 Swiss time and the page is shown in English
- **THEN** the tooltip ends with "Last checked: Tu December 22 2:05 PM 2026."

#### Scenario: The Opponent Captain re-checked later

- **WHEN** the Opponent Captain re-checked their own side after the Organizer's last check
- **THEN** the Organizer's tooltip still names the time of the Organizer's last check

#### Scenario: A kept Venue Occupancy count

- **WHEN** the last check fetched both team schedules but not the home club's schedule
- **THEN** the tooltip names the home club's older Check Time

#### Scenario: Never checked

- **WHEN** the Postponement has no Check Time
- **THEN** the tooltip reads "Re-check both teams' schedules and the venue occupancy on click-tt.ch.", without "Last checked"

#### Scenario: Only the Opponent Captain has checked

- **WHEN** the Organizer's check never succeeded and the Opponent Captain's re-check of their own side did
- **THEN** the Organizer's tooltip has no "Last checked" sentence

### Requirement: The Check Time reaches keyboard and screen reader users on the Organizer page

The "Last checked" sentence SHALL be part of the accessible description of "Refresh schedule check", in the first page load and in every partial update. After a refresh the focus SHALL stay on the button.

#### Scenario: Screen reader

- **WHEN** a screen reader user focuses "Refresh schedule check"
- **THEN** the description read after the button's name includes the "Last checked" sentence

#### Scenario: Focus after a refresh

- **WHEN** the Organizer refreshes the schedule check with the keyboard
- **THEN** "Refresh schedule check" still has the focus
- **AND** its description names the new Check Time

### Requirement: Add player refuses a name already on the team

In "Players", adding a name that a Player of that team already carries, ignoring letter case and surrounding spaces, SHALL be refused with HTTP status 400 and the message "Player name is already on this team" ("Spielername ist schon in der Mannschaft"). The message SHALL appear and be announced like the blank-name message, the entered name SHALL stay in the field, and the section SHALL stay open.

#### Scenario: Same name in another letter case

- **WHEN** the Organizer's team holds "Anna Meier" and the Organizer adds "anna meier" to that team
- **THEN** no Player is added
- **AND** the form says "Player name is already on this team", the field still holds "anna meier" and the "Players" section is open

#### Scenario: Shown at the field

- **WHEN** the form shows the message
- **THEN** the name field is marked invalid and described by the message
- **AND** focus stays on the control used, the name field or "Add player"
- **AND** the automated accessibility check passes

#### Scenario: The other team may carry the name

- **WHEN** the Organizer's team holds "Anna Meier" and the Organizer adds "Anna Meier" to the other team's roster
- **THEN** the Player appears in the other team's roster

#### Scenario: A stale tab after the confirmation

- **WHEN** the Postponement is Confirmed and a stale tab adds a name already on that team
- **THEN** the page shows the alert "Reopen the postponement to change proposed dates or players." ("Öffne die Verschiebung wieder, bevor du Termine oder Spieler änderst.")
- **AND** the alert is in view without scrolling, next to the control used
- **AND** the rest of the page is unchanged

#### Scenario: In German

- **WHEN** the page is in German and the Organizer adds a name already on that team
- **THEN** the form says "Spielername ist schon in der Mannschaft"
