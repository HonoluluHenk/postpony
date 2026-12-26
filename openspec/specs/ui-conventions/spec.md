## Purpose

UI conventions are the rules every page of PostPony follows and a test can observe: one page column, one page title, one filled button per view, focus that stays put, tooltips a keyboard can reach and dismiss, and accessibility that does not depend on colour or on helper text. The look itself (colours, radii, type) and the tone of the copy are not restated here; they live in `docs/ux-guidelines.md`, decided in ADR-0030. The copy rules an automated check enforces are in localization.

## Requirements

### Requirement: One page column and one left edge

Every page SHALL lay its content out in one column, designed for a 390 px wide phone and centred at one shared page width on wider screens, with no sidebar. The site header and footer SHALL sit in that column: the logo, the page title, the content and the footer text start on the same left edge, and the language select ends on the content's right edge. No page SHALL scroll horizontally from 320 px width.

#### Scenario: Desktop

- **WHEN** the start page or the Organizer page is shown at 1280 px width
- **THEN** the logo, the `h1`, the first content element and the footer text share one left edge
- **AND** the language select ends on the content's right edge

#### Scenario: Phone

- **WHEN** any page is shown at 320 px or 390 px width
- **THEN** it does not scroll horizontally

### Requirement: One page title

Every page SHALL have exactly one `h1`, no skipped heading level, and no heading or table caption that repeats another. Titles SHALL be left-aligned. A boosted navigation SHALL bring the new page's `h1` and browser tab title with it and SHALL move focus to the page title.

#### Scenario: Heading order

- **WHEN** a screen-reader user lists the headings of any page, in any Status
- **THEN** there is one `h1` and no level is skipped

#### Scenario: Boosted navigation

- **WHEN** a user follows a boosted link from one wizard step to the next
- **THEN** the `h1` and the tab title are the new step's, and focus is on the page title

### Requirement: One filled button per view

Each view SHALL have at most one filled button, and it is the next step: "Generate" in Draft, "Confirm date" in Voting, the calendar export in Confirmed. Two lists of equal choices are the only exceptions: "Confirm date" is filled on each confirmable row, and "Select" on every Match of the matches step. Secondary actions SHALL use the bordered button and actions on a row text buttons.

#### Scenario: Counting filled buttons

- **WHEN** the filled buttons of the Organizer page are counted in Draft and in Confirmed
- **THEN** there is exactly one in each: "Generate", and the calendar export

#### Scenario: Equal choices

- **WHEN** the matches step lists fourteen Matches
- **THEN** each row carries one filled "Select"

### Requirement: Unavailable actions

An action that is unavailable for now SHALL stay visible and disabled, drawn outlined rather than as a filled block, with the reason stated once for the whole list and linked to each disabled control as its description. An action that can never come back for this Postponement SHALL be removed and replaced by its reason. An action a Status locks SHALL be removed from the page and refused by the server (see postponement).

#### Scenario: Disabled with a reason

- **WHEN** a screen-reader user focuses a disabled "Confirm date"
- **THEN** they hear the one sentence that says when a date can be confirmed

#### Scenario: Gone for good

- **WHEN** the Planning Window has ended
- **THEN** the forms to add dates are not shown disabled; a sentence says why no date can be added

### Requirement: Focus stays on or near the control used

After a partial page update, keyboard focus SHALL stay on the control the user activated when it still exists, and otherwise SHALL move to a heading that names where they are. A partial update SHALL NOT scroll the page.

#### Scenario: Control still there

- **WHEN** the Organizer hides a date
- **THEN** focus is on that row's "Show" button and the page has not scrolled

#### Scenario: Control gone

- **WHEN** the Organizer deletes a Proposed Date
- **THEN** focus moves to the "Proposed dates" heading

### Requirement: Tooltips are reachable and dismissible

A tooltip's text SHALL be exposed as the accessible description of its control and SHALL appear on hover and on keyboard focus. Pressing Escape SHALL hide a visible tooltip and leave focus where it is (WCAG 1.4.13); the tooltip SHALL stay hidden until both focus and pointer have left the control and SHALL show again on return. Escape SHALL still close an open dialog.

#### Scenario: Escape

- **WHEN** a keyboard user focuses a vote option, sees its tooltip and presses Escape
- **THEN** the tooltip is hidden and focus is still on the option

#### Scenario: Coming back

- **WHEN** the user moves focus away and back to that option
- **THEN** its tooltip shows again

#### Scenario: Dismissed tooltip survives a save

- **WHEN** a Participant dismisses a tooltip with Escape and then saves a Vote with that control
- **THEN** the tooltip stays hidden after the update

#### Scenario: Dismissed tooltip survives a re-check

- **WHEN** a captain dismisses the tooltip of "Refresh schedule check" with Escape and then runs the check with the keyboard
- **THEN** the button still has the focus and its tooltip stays hidden after the update

### Requirement: Labels and accessible names

Every field SHALL keep a visible label and every control an accessible name; removing helper text MUST NOT remove meaning. A control repeated per row SHALL be named with its row (the date, the Player, the Match). An accessible name SHALL contain the control's visible label (WCAG 2.5.3) and SHALL NOT contain icon names.

#### Scenario: Row controls

- **WHEN** a screen-reader user tabs through the "Hide" buttons of several Proposed Dates
- **THEN** each is announced with its date

#### Scenario: Copy buttons

- **WHEN** a screen-reader user reaches the copy button of a sharing link
- **THEN** its name says which link it copies

### Requirement: Secondary material sits in native disclosures

Material that is not needed for the view's task SHALL sit in a native disclosure, closed by default and operable with the keyboard and without JavaScript: Players, Votes by Player, a row's own-team Votes, other Proposed Dates once one is confirmed. The details behind a chip SHALL open in a popup instead. A section, list or button with nothing to show SHALL NOT be rendered.

#### Scenario: Keyboard

- **WHEN** a keyboard user presses Enter or Space on the "Players" summary
- **THEN** the section opens

#### Scenario: Nothing to show

- **WHEN** neither team has Players
- **THEN** no "Votes by player" section is rendered

### Requirement: Results and errors are announced where they belong

The result of an action SHALL be announced as a short status message. A validation error SHALL be shown at the field it concerns, marked invalid and described by the error, as an alert in the page's language. A destructive action SHALL ask first and say what is lost.

#### Scenario: Status message

- **WHEN** the Organizer confirms a date
- **THEN** the page announces "Date confirmed"

#### Scenario: Field error

- **WHEN** a form is submitted with an invalid date
- **THEN** the date field is marked invalid and its error is announced with it

### Requirement: Refused partial updates show their error

When the server refuses or fails a partial page update, its message SHALL appear as an alert in the page's error area, in the page's language, and the rest of the page SHALL stay as it was. The error area SHALL exist in the initial render of every page. The alert SHALL lie over the page: focus SHALL stay where it was, and nothing on the page SHALL move or scroll. A press on the alert SHALL close it. A field validation error SHALL still show at its field.

#### Scenario: Organizer in a stale tab after a confirm

- **WHEN** the Organizer has two tabs on one Postponement, confirms a date in the first, and chooses "Hide" on a Proposed Date in the second, which still shows the Voting view
- **THEN** the second tab shows an alert "Reopen the postponement to change proposed dates or players."
- **AND** the Proposed Dates and the page head of the second tab are unchanged
- **AND** the automated accessibility check passes

#### Scenario: Opponent Captain in a stale tab after a confirm

- **WHEN** the Opponent Captain's tab still shows the Voting view after the Organizer confirmed a date, and the Opponent Captain marks a Proposed Date Accepted
- **THEN** the tab shows an alert "The postponement is confirmed: you can no longer change proposed dates or players."
- **AND** the Proposed Dates and the head of the tab are not re-rendered
- **AND** after a reload the date is not Accepted
- **AND** the automated accessibility check passes

#### Scenario: Concurrent save conflict

- **WHEN** a captain's partial update loses the race against another save to the same Postponement
- **THEN** the page shows an alert "Another change was saved in the meantime. Reload the page and try your change again."
- **AND** the rest of the page is unchanged

#### Scenario: In the page's language

- **WHEN** the Organizer's page is in German and a partial update is refused because the Postponement is Confirmed
- **THEN** the alert shows the German message

#### Scenario: Unknown Postponement

- **WHEN** a partial update is sent for a Postponement that does not exist
- **THEN** the page shows an alert that the Postponement was not found, and the rest of the page is unchanged

#### Scenario: Next successful update clears the alert

- **WHEN** a partial update after a refusal succeeds
- **THEN** the alert is gone

#### Scenario: Field errors unchanged

- **WHEN** the Organizer submits the single-date form with a date after the Planning Window
- **THEN** the date field is marked invalid and its error is shown at the field, not in the page's error area

#### Scenario: The next tap hits

- **WHEN** the server refuses a Vote and the Participant at once taps another vote option of the same date
- **THEN** that option is selected and its Vote is saved

### Requirement: Accessible contrast and focus

Text and controls SHALL meet WCAG AA contrast on the page's surfaces, and every control SHALL show a visible focus ring. The automated accessibility check SHALL pass on every page, in every Status and at phone and desktop width, with its disclosures open as well. Green, amber and red SHALL carry meaning only: Votes, exceptions and errors.

#### Scenario: Automated check

- **WHEN** the automated accessibility check runs on the Organizer page in Draft, Voting and Confirmed, and on the opponent, join and wizard pages
- **THEN** it reports no violation

#### Scenario: Focus ring

- **WHEN** a keyboard user tabs to a button, a field, a select or a disclosure summary
- **THEN** a focus ring is visible on it

### Requirement: Every chip opens its details

Every chip SHALL be a button that opens a popup with more details than its text. A text without further details SHALL be plain text and SHALL NOT look like a chip. The chip's text SHALL make sense without the popup, and a chip repeated per row SHALL be named with its date. At most one chip popup SHALL be open at a time.

#### Scenario: Click or tap

- **WHEN** a user clicks or taps a chip
- **THEN** a popup with its details opens next to it, and a second click closes it

#### Scenario: Another chip

- **WHEN** a popup is open and the user opens another chip
- **THEN** the first popup closes

#### Scenario: Screen reader

- **WHEN** a screen-reader user reaches the chip "1 clash" of a date
- **THEN** it is announced as a button named "1 clash" with that date, and as collapsed or expanded

#### Scenario: Nothing more to show

- **WHEN** the match-finding wizard lists a postponed Match
- **THEN** "Postponed" is plain text beside the time, not a chip

### Requirement: Chip popups close and stay on screen

A chip's popup SHALL open and close with the keyboard and without JavaScript, SHALL close on Escape and on a click outside it, and SHALL leave or return focus to its chip. It SHALL stay fully on screen from 320 px width on. It SHALL be closed after a partial update that replaces its chip, with focus on the new chip.

#### Scenario: Escape

- **WHEN** a keyboard user opens a chip with Enter and presses Escape
- **THEN** the popup closes and focus is on the chip

#### Scenario: Click outside

- **WHEN** a popup is open and the user clicks elsewhere on the page
- **THEN** the popup closes

#### Scenario: Without JavaScript

- **WHEN** scripts are disabled and the user clicks a chip
- **THEN** its popup opens

#### Scenario: Phone

- **WHEN** any chip is opened at 320 px or 390 px width
- **THEN** its popup is fully visible and the page does not scroll horizontally

### Requirement: The Status chip lists the next steps

Wherever a page head or Status block shows the Status, its chip SHALL open to the next steps of the reader's role in that Status: Organizer, Opponent Captain or Player. The steps SHALL name only what the page offers in that state, controls by their visible label. A Status without a possible next step SHALL be plain text.

#### Scenario: Organizer in Voting

- **WHEN** the Organizer opens "Status: Voting"
- **THEN** the popup says to send both links under 'Sharing links', to wait until the opponent captain accepts a date, and to confirm an accepted date

#### Scenario: Organizer with every date hidden

- **WHEN** the Organizer hides the last visible Proposed Date and opens "Status: Voting"
- **THEN** the popup first says to show a date, then lists the Voting steps

#### Scenario: Player in Voting

- **WHEN** a Player who chose their name opens "Status: Voting"
- **THEN** the popup says to vote on each date and that the organizer then confirms one

#### Scenario: Player before choosing a name

- **WHEN** a Player opens "Status: Voting" on the join page's name step
- **THEN** the popup says to enter or select a name and then vote, and that the organizer then confirms one date

#### Scenario: Player without a date to vote on

- **WHEN** every Proposed Date is hidden from the Player's team, on the name step or the vote step
- **THEN** "Status: Voting" is plain text

#### Scenario: Opponent Captain without a visible date

- **WHEN** the Organizer has hidden every Proposed Date and the Opponent Captain opens "Status: Voting"
- **THEN** the popup says only to wait until the organizer proposes dates

#### Scenario: Status changes without a reload

- **WHEN** the Organizer confirms a date
- **THEN** the chip reads "Status: Confirmed" and its popup lists the steps for Confirmed

#### Scenario: No step possible

- **WHEN** the Organizer, the Opponent Captain or a Player opens a Draft Postponement whose Planning Window has ended
- **THEN** "Status: Draft" is plain text

### Requirement: Match-ups use the reader's language

Pages SHALL join the teams of a Match with "vs" in English and "gegen" in German, in the page head and in the lines that list Matches alike. The name stored with a Postponement SHALL be worded in its creator's Locale.

#### Scenario: German page head

- **WHEN** a German reader opens the Organizer or join page of the Match of Ostermundigen and Thun
- **THEN** the head reads "Ostermundigen gegen Thun"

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

#### Scenario: A choice overruled by a "Set all" that fails

- **WHEN** a Participant selects a vote option, chooses "Set all: No" right after it, and the connection is lost
- **THEN** the alert stays, the option is still selected, and it is saved only when the Participant chooses it again, changes another Vote or leaves the page

#### Scenario: Trying again

- **WHEN** the Participant chooses the same or another option after that, and the save succeeds
- **THEN** the Vote is saved, "Votes saved" is shown and the alert is gone

#### Scenario: No answer in time

- **WHEN** the server does not answer a change within 60 seconds
- **THEN** the same alert is shown

#### Scenario: A newer choice replaces a running save

- **WHEN** a Participant chooses another option while a save is running
- **THEN** no alert is shown for the replaced save

### Requirement: A page or sort order without an answer says that it could not be loaded

When a followed link, a new sort order of the Proposed Dates or a form that leads to the next page gets no answer within 60 seconds, the page's error area SHALL show an alert in the page's language: "The page could not be loaded. Check your connection and try again." A lost connection SHALL show the same. The next page or sort order that loads SHALL remove it. A request that ends because the user leaves the page, and one replaced by another page or sort order, SHALL show no alert.

#### Scenario: Connection lost while following a link

- **WHEN** a user follows the link to the start page and the connection is lost
- **THEN** the alert is shown and announced

#### Scenario: No answer in time

- **WHEN** the server does not answer a followed link or a new sort order within 60 seconds
- **THEN** the same alert is shown

#### Scenario: Trying again

- **WHEN** the user follows the link or chooses the sort order again and it loads
- **THEN** the new page or order is shown and the alert is gone

#### Scenario: Another page chosen meanwhile

- **WHEN** a user follows a second link while the first one still loads, the second page shows, and the first request then fails
- **THEN** no alert is shown

#### Scenario: Connection lost while choosing a Match

- **WHEN** a captain chooses "Select" on a Match in the create wizard and the connection is lost
- **THEN** the same alert is shown, and focus is still on that "Select"

### Requirement: A page or sort order without an answer leaves the page as it was

After a followed link or a new sort order without an answer, the page, its address and what the user typed SHALL stay as they were, and focus SHALL stay on the control used. The selected sort option SHALL be the order the list shows; focus on the sort control SHALL be on that option.

#### Scenario: Typed text

- **WHEN** the Organizer has typed a date, follows the link to the start page, and the connection is lost
- **THEN** the Organizer page and its address stay, and the typed date is still in its field

#### Scenario: Sort option

- **WHEN** a captain's Proposed Dates are sorted by date, the captain chooses "Availability", and the connection is lost
- **THEN** the list keeps its order, and "Date" is selected

#### Scenario: Sorting again by keyboard

- **WHEN** the captain chose the order with an arrow key, the connection was lost, and they press the same key again
- **THEN** the new order is requested again

### Requirement: A page of an older build is loaded anew

When a page that an older build rendered sends its next request inside the app, the browser SHALL load the page of the running build. A followed link or a new sort order SHALL open the page or order asked for. A change SHALL be carried out before the page loads anew. A page of the running build SHALL NOT be reloaded for this reason.

#### Scenario: New sort order in an old tab

- **WHEN** a new build was deployed while a captain page was open, and the captain chooses another sort order
- **THEN** the page of the running build loads and shows the dates in that order
- **AND** no part of the page appears twice

#### Scenario: Change in an old tab

- **WHEN** a new build was deployed while the Organizer page was open, and the Organizer hides a Proposed Date
- **THEN** the date is hidden and the page of the running build loads

#### Scenario: Tab of the running build

- **WHEN** a captain chooses another sort order on a page of the running build
- **THEN** only the list changes and the page does not reload

### Requirement: Nothing is cut off from 320 px width

320 px SHALL be the smallest supported screen width (WCAG 2.2 AA, reflow). From that width on, text, controls and open tooltips SHALL stay inside the page column, and the content of a card SHALL stay inside the card. A table in its own scroll area MAY be wider than the area.

#### Scenario: Smallest phone in German

- **WHEN** any page is shown in German at 320 px width, in any Status
- **THEN** no text or control reaches over the edge of its card or of the page column

#### Scenario: Long team name

- **WHEN** the opponent page of a team with a long name is shown at 320 px width
- **THEN** the team's tally wraps inside its card, and the counts stay together on one line

### Requirement: Focus rings are visible on every side

The focus ring of a control SHALL be visible on all four sides, from 320 px width. This includes "Skip to main content", which SHALL stay hidden until it has focus.

#### Scenario: First press of Tab

- **WHEN** a keyboard user presses Tab on a freshly loaded page
- **THEN** "Skip to main content" is shown with its whole focus ring on the screen

### Requirement: Date and time pickers close

An open date or time picker SHALL close on Escape, on a press outside it, on a second press on its button and when another picker opens; a picker without a time SHALL also close when a day is picked. A press on the picker or its own field SHALL NOT close it. After Escape, focus SHALL stay in the field when it was there and SHALL otherwise be on the picker's button. A press outside SHALL leave focus on what was pressed. The page SHALL NOT scroll.

#### Scenario: Escape

- **WHEN** the Organizer opens a picker with its button and presses Escape
- **THEN** the picker closes, focus is on the button and the page has not scrolled

#### Scenario: Press outside

- **WHEN** a picker is open and the Organizer presses another field
- **THEN** the picker closes and that field has focus

#### Scenario: A day is picked

- **WHEN** the Organizer picks a day in the picker of "From" or "To", also the day already selected
- **THEN** the picker closes and focus is on its button

#### Scenario: A day with a time

- **WHEN** the Organizer picks a day in the picker of "Add one date"
- **THEN** the picker stays open, so that the time can be set

#### Scenario: Another picker

- **WHEN** a picker is open and the Organizer opens another one
- **THEN** only the second picker is open

#### Scenario: Open dialog

- **WHEN** a dialog or a chip's popup is open together with a picker and the user presses Escape
- **THEN** the dialog or popup closes first, and the next Escape closes the picker
