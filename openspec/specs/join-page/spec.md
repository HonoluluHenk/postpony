## Purpose

The join page is what a Player sees after opening their team's player invitation link: first the view to pick or add their name, then the vote view, and once the Postponement is Confirmed the result. This capability defines what these three views show and how they behave. How a Participant's identity is held on the device is defined in participant-identity, the Vote itself in voting, and the rules every page shares in ui-conventions.

## Requirements

### Requirement: Join head

Outside `Confirmed`, every join view SHALL open with the same head as the Organizer page: the match-up ("Home vs Guest") as the page's only `h1`, and beneath it the Match's original date and the Status. The browser tab title SHALL be the match-up. No content heading or line SHALL repeat the title, and a boosted navigation SHALL bring the matching title with it.

#### Scenario: Opening an invitation link

- **WHEN** a Player opens their team's invitation link
- **THEN** the page's one `h1` names the Match, and the line beneath shows its original date and "Status: Voting"
- **AND** the tab title names the Match too

#### Scenario: From picking a name to voting

- **WHEN** the Player continues from the pick view to the vote view
- **THEN** the head with the match-up, the original date and the Status stays the same

### Requirement: Pick or add a Player

The first view SHALL let the visitor pick their name from their team's roster, as a group of radio buttons whose accessible names are the Player names only, or enter a new name in a text field, and continue with one "Continue" button on the form's left edge. With an empty roster the field SHALL be labelled "Your name" instead of "Or enter your name". A device that already holds a Participant identity for this team SHALL go straight to the vote view.

#### Scenario: Roster Player joins

- **WHEN** a visitor selects their name and chooses "Continue"
- **THEN** they reach the vote view as that Participant

#### Scenario: New name

- **WHEN** a visitor enters a name that is not in the roster and continues
- **THEN** a Player with that name is added to the team and they reach the vote view

#### Scenario: Radios read the names only

- **WHEN** a screen-reader user moves through the roster radios
- **THEN** each is announced by the Player's name, with no icon name in front

### Requirement: Pick view error state

Continuing without a selection or a name SHALL re-render the view with one alert ("Select your name or enter a new one."), placed clear of the head. The radio group and the name field SHALL be marked invalid and described by the alert. Focus SHALL move to the first invalid control: the first radio, or the name field when the roster is empty.

#### Scenario: Nothing chosen

- **WHEN** a visitor chooses "Continue" without picking or entering a name
- **THEN** the alert is shown, the radio group is announced as invalid with the alert as its description, and focus is on the first radio

### Requirement: Vote view

The vote view SHALL list the Proposed Dates the Participant's team is polled on, under a heading that names the Participant ("Availability of Anna Meier", in German "Verfügbarkeit von Anna Meier"; see participant-identity), grouped by week, each date as a group of three radio options (Yes, If necessary, No) labelled with the date in the page's date format. The view SHALL carry no intro, glossary or hint paragraph.

#### Scenario: Dates read like the head

- **WHEN** a Participant looks at the vote view in German
- **THEN** each date group is labelled like "Do 14. Januar 20:00 2027", the format the head uses for the original date

#### Scenario: Only the team's poll

- **WHEN** a date is hidden by the Organizer, or taken out of the opponent team's poll by the Opponent Captain
- **THEN** the affected team's vote view does not list it

#### Scenario: No dates to vote on

- **WHEN** the team's poll holds no date
- **THEN** the view says that no dates have been proposed yet and that the Organizer is still deciding
- **AND** the heading still names the Participant

#### Scenario: Long name

- **WHEN** the Participant's name is longer than a line at 390 px width, with or without spaces
- **THEN** the heading shows the whole name on as many lines as it needs, and the page does not scroll sideways

### Requirement: Votes save at once

A change of a vote option SHALL be saved at once, without a submit button. The page SHALL say "Votes saved" as a status, and focus SHALL return to the option used without the page scrolling. Without JavaScript a "Save votes" button SHALL submit the form instead.

#### Scenario: Voting

- **WHEN** a Participant selects "If necessary" on a date
- **THEN** the Vote is saved without a further click, "Votes saved" is announced, and focus is still on that option

#### Scenario: Without JavaScript

- **WHEN** a Participant without JavaScript selects options and chooses "Save votes"
- **THEN** the Votes are saved and shown as saved on the returned page, with "Votes saved" in view

### Requirement: Set all

Above the dates the vote view SHALL offer "Set all" with three secondary (bordered) buttons, each named in full for assistive technology ("Set all: Yes"). Choosing one SHALL set every listed date to that value, overwriting earlier picks, and save directly, with and without JavaScript. The three buttons SHALL fit on one line at 390 px width in English and German.

#### Scenario: One answer for every date

- **WHEN** a Participant chooses "Set all: No" after having picked "Yes" on one date
- **THEN** every date shows "No" and the Votes are saved

#### Scenario: Without JavaScript

- **WHEN** a Participant without JavaScript chooses "Set all: No"
- **THEN** every listed date is saved as "No" and shown so on the returned page

### Requirement: Venue on the vote view

The vote view SHALL name a week's Venue beside the week heading the first time that Venue appears and wherever it differs from the week before, not on every week. A Venue whose Venue Occupancy is above zero SHALL always be named, with the number of other home Matches at it. A week whose dates use different Venues, or that has a date with other home Matches, SHALL name the Venue on each date instead, on its own line above the vote options. The vote view SHALL show no Clash chips.

#### Scenario: Same Venue for weeks

- **WHEN** three weeks of dates all use the same Venue and none has other home Matches
- **THEN** the Venue is named at the first week's heading only

#### Scenario: Busy Venue

- **WHEN** a date's Venue has other home Matches around its time
- **THEN** the vote view names the Venue with that count on that date

#### Scenario: Different counts in one week

- **WHEN** two dates of one week share a Venue, one with one other home Match and one with none
- **THEN** each date names the Venue, the first as "(1) Turnhalle orange, 1 other match" and the second without a count

#### Scenario: Screen reader

- **WHEN** a screen-reader user lists the headings or enters a date's vote options
- **THEN** the week heading and the name of the option group contain neither the Venue nor the popup's text

### Requirement: Vote-option tooltips

Every vote option and every "Set all" button SHALL be described by a short explanation ("Yes, I have time", "I'll make it work if needed", "I don't have time"), exposed as its accessible description and shown as a tooltip on hover and on keyboard focus. When one option is focused and another hovered, only the hovered one's tooltip SHALL show.

#### Scenario: Screen reader

- **WHEN** a screen-reader user reaches the "If necessary" option
- **THEN** they hear its explanation as the option's description, without hovering

#### Scenario: Hover wins

- **WHEN** one option has focus and the pointer rests on another
- **THEN** only the hovered option's tooltip is shown

### Requirement: Vote-option tooltips sit by their option

A vote-option tooltip SHALL open directly below its own option, stay on screen from 320 px to 1280 px width, and never cover its option, that option's date, or the "Set all" label.

#### Scenario: Keyboard focus

- **WHEN** a keyboard user focuses the "No" option of a date at 390 px width
- **THEN** its tooltip is fully visible next to that option and covers neither the option nor its date

#### Scenario: Narrow German phone

- **WHEN** a German or English vote view is shown at 320 px width and any option is focused
- **THEN** its tooltip stays inside the screen

### Requirement: Vote summary

Below the form the vote view SHALL show a "Vote summary": one table of the Participant's own team's tally per Proposed Date. It SHALL remain a real table at every width, compact on phones, with dates in the page's date format.

#### Scenario: Summary on a phone

- **WHEN** the summary is shown at 320 px or 390 px width
- **THEN** it is a four-column table that fits its card, with every heading and count readable, and assistive technology still reads it as a table

### Requirement: Calendar export and Switch Participant on the vote view

While its poll holds at least one date, the vote view SHALL offer the calendar export as a secondary (bordered) button; the feed is personalized for the Participant (see ical-export). The view SHALL offer Switch Participant ("Not you? Vote as someone else"), defined in participant-identity, once, as a secondary (bordered) button at the heading, before the vote options. With JavaScript on, the view SHALL have no filled button.

#### Scenario: Export from the vote view

- **WHEN** a Participant chooses the calendar export
- **THEN** a calendar file with the team's poll dates is downloaded

#### Scenario: Heading and control on one line

- **WHEN** the heading and Switch Participant fit on one line
- **THEN** they share it; otherwise the control is under the heading, and neither is cut

#### Scenario: Keyboard order

- **WHEN** a keyboard user moves through the vote view from the top
- **THEN** they reach Switch Participant before the first vote option

#### Scenario: After a save

- **WHEN** a Participant's Vote is saved
- **THEN** the heading still names the Participant and Switch Participant is still beside it

### Requirement: Confirmed view of the join page

Once the Postponement is `Confirmed`, the invitation link SHALL show the result instead of the pick or vote view: the confirmed date as the `h1`, the match-up beneath, and a meta line with "Originally" and the original date, without the Status. The view SHALL say that voting is closed and SHALL offer the calendar export as its one filled button while the confirmed date is still votable. It SHALL offer neither the form to pick or add a Player nor Switch Participant.

#### Scenario: Opening the link after the date is confirmed

- **WHEN** a Player opens their invitation link for a Confirmed Postponement
- **THEN** the `h1` is the confirmed date, the match-up is beneath it, and the page says voting is closed
- **AND** there is no form to register and no control to switch Participant

#### Scenario: Exporting the result

- **WHEN** the Player chooses the calendar export in the Confirmed view
- **THEN** the downloaded file holds one event, the confirmed date

### Requirement: The Venue chip opens the address and the other Matches

On the vote view the popup of a Venue SHALL show its full name, address, postal code and city, as far as they are known, and each other home Match counted for that date with its start time, the home club's team and the opponent. A Venue the Postponement does not know SHALL be named by its number ("Venue 1"): as plain text on a date without other home Matches, and as a chip that lists the Matches, without an address, otherwise.

#### Scenario: Quiet Venue

- **WHEN** a Player opens a Venue without other home Matches
- **THEN** the popup shows the full name and address only

#### Scenario: Busy Venue

- **WHEN** a Player opens "(1) Turnhalle orange, 2 other matches"
- **THEN** the popup also lists both Matches, for example "7:00 PM Thun II vs Port"

#### Scenario: Opening does not vote

- **WHEN** a Player opens and closes a Venue chip on a date
- **THEN** no Vote is saved and the selected options stay as they were

#### Scenario: Unknown Venue

- **WHEN** a date's Venue is not known and has no other home Matches
- **THEN** the date shows "Venue 1" as plain text

#### Scenario: Unknown busy Venue

- **WHEN** a date's Venue is not known and two other home Matches are counted for it
- **THEN** the date shows the chip "Venue 1, 2 other matches" and its popup lists both Matches without an address

### Requirement: A name on the roster joins as that Player

A visitor who enters a name that a Player of their team already carries, ignoring letter case and surrounding spaces, SHALL join as that Player. No second Player SHALL be added.

#### Scenario: Typing a roster name

- **WHEN** the roster holds "Anna Meier" and a visitor enters "anna meier" and chooses "Continue"
- **THEN** they reach the vote view as the Participant "Anna Meier"
- **AND** the roster still holds one "Anna Meier"

### Requirement: The same new name entered twice becomes one Player

When two visitors of one team enter the same new name at the same moment, the team SHALL get one Player with that name. The visitor saved first SHALL join as that Player; the other request SHALL be refused with HTTP status 409 and the message "Another change was saved in the meantime. Reload the page and try your change again." in the page's language.

#### Scenario: Two visitors enter the same new name

- **WHEN** two visitors of one team enter "Bruno" at the same moment, a name not yet on the roster
- **THEN** the team holds one Player "Bruno"
- **AND** one visitor reaches the vote view as "Bruno"
- **AND** the other is refused with HTTP status 409 and the message

#### Scenario: After the refusal

- **WHEN** the refused visitor reloads the page and lets the browser send the form again
- **THEN** they reach the vote view as "Bruno"
- **AND** the team still holds one "Bruno"

#### Scenario: Opening the invitation link after the refusal

- **WHEN** the refused visitor opens their invitation link again instead
- **THEN** "Bruno" is in the name list and they can pick it

### Requirement: "Votes saved" shows at the bottom of the screen

After every save, of one option or of "Set all", "Votes saved" SHALL show in a small bar at the bottom of the screen that stays in view while the Participant scrolls. The bar SHALL move nothing on the page and SHALL NOT cover the control that has just been used. The message SHALL go away after a few seconds, or as soon as the next save starts; without JavaScript it stays. Every save SHALL be announced.

#### Scenario: First save

- **WHEN** a Participant votes for the first time after the page has loaded
- **THEN** "Votes saved" is shown and every vote option is where it was before

#### Scenario: A later save

- **WHEN** a Participant votes again while "Votes saved" from the save before is shown
- **THEN** the message goes away, and it is shown and announced again once the new Vote is saved

#### Scenario: Voting at the end of a long list

- **WHEN** a Participant votes on the last of many dates
- **THEN** "Votes saved" is visible without scrolling, and it covers neither the option used nor its date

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

### Requirement: "Set all" covers the dates under it

While the Participant scrolls, "Set all" SHALL stay in view at the top of the screen, and no part of a date SHALL show on it, behind its label or in the space above it. With reduced motion it SHALL stay in its place in the page instead.

#### Scenario: Scrolled list

- **WHEN** a Participant scrolls the vote view until a date is under "Set all", at 320 px, 390 px or 1280 px width
- **THEN** no part of that date is visible on "Set all", behind its label or above it

#### Scenario: Reduced motion

- **WHEN** a Participant who prefers reduced motion scrolls the vote view
- **THEN** "Set all" scrolls away with the page

### Requirement: "Set all" does not hide the option in focus

A vote option that a keyboard user moves to SHALL be visible below the pinned "Set all", and below the alert of a failed "Set all". A tap on an option SHALL NOT scroll the page.

#### Scenario: Moving back through the dates

- **WHEN** a Participant presses Shift+Tab and the option before is under the pinned "Set all"
- **THEN** the page scrolls until that option is fully below "Set all"
