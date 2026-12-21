## Purpose

UI conventions are the rules every page of PostPony follows and a test can observe: one page column, one page title, one filled button per view, focus that stays put, tooltips a keyboard can reach and dismiss, and accessibility that does not depend on colour or on helper text. The look itself (colours, radii, type) and the tone of the copy are not restated here; they live in `docs/ux-guidelines.md`, decided in ADR-0030. The copy rules an automated check enforces are in localization.

## Requirements

### Requirement: One page column and one left edge

Every page SHALL lay its content out in one column, designed for a 390 px wide phone and centred at one shared page width on wider screens, with no sidebar. The site header and footer SHALL sit in that column: the logo, the page title, the content and the footer text start on the same left edge, and the language select ends on the content's right edge. No page SHALL scroll horizontally at 390 px.

#### Scenario: Desktop

- **WHEN** the start page or the Organizer page is shown at 1280 px width
- **THEN** the logo, the `h1`, the first content element and the footer text share one left edge
- **AND** the language select ends on the content's right edge

#### Scenario: Phone

- **WHEN** any page is shown at 390 px width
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

### Requirement: Labels and accessible names

Every field SHALL keep a visible label and every control an accessible name; removing helper text MUST NOT remove meaning. A control repeated per row SHALL be named with its row (the date, the Player, the Match). An accessible name SHALL contain the control's visible label (WCAG 2.5.3) and SHALL NOT contain icon names.

#### Scenario: Row controls

- **WHEN** a screen-reader user tabs through the "Hide" buttons of several Proposed Dates
- **THEN** each is announced with its date

#### Scenario: Copy buttons

- **WHEN** a screen-reader user reaches the copy button of a sharing link
- **THEN** its name says which link it copies

### Requirement: Secondary material sits in native disclosures

Material that is not needed for the view's task SHALL sit in a native disclosure, closed by default and operable with the keyboard and without JavaScript: Players, Votes by Player, a row's own-team Votes, the Matches behind a Venue Occupancy chip, other Proposed Dates once one is confirmed. A section, list or button with nothing to show SHALL NOT be rendered.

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

### Requirement: Accessible contrast and focus

Text and controls SHALL meet WCAG AA contrast on the page's surfaces, and every control SHALL show a visible focus ring. The automated accessibility check SHALL pass on every page, in every Status and at phone and desktop width, with its disclosures open as well. Green, amber and red SHALL carry meaning only: Votes, exceptions and errors.

#### Scenario: Automated check

- **WHEN** the automated accessibility check runs on the Organizer page in Draft, Voting and Confirmed, and on the opponent, join and wizard pages
- **THEN** it reports no violation

#### Scenario: Focus ring

- **WHEN** a keyboard user tabs to a button, a field, a select or a disclosure summary
- **THEN** a focus ring is visible on it
