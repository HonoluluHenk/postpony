# Spec Delta

## MODIFIED Requirements

### Requirement: Secondary material sits in native disclosures

Material that is not needed for the view's task SHALL sit in a native disclosure, closed by default and operable with the keyboard and without JavaScript: Players, Votes by Player, a row's own-team Votes, other Proposed Dates once one is confirmed. The details behind a chip SHALL open in a popup instead. A section, list or button with nothing to show SHALL NOT be rendered.

#### Scenario: Keyboard

- **WHEN** a keyboard user presses Enter or Space on the "Players" summary
- **THEN** the section opens

#### Scenario: Nothing to show

- **WHEN** neither team has Players
- **THEN** no "Votes by player" section is rendered

## ADDED Requirements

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

A chip's popup SHALL open and close with the keyboard and without JavaScript, SHALL close on Escape and on a click outside it, and SHALL leave or return focus to its chip. It SHALL stay fully on screen from 360 px width on. It SHALL be closed after a partial update that replaces its chip, with focus on the new chip.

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

- **WHEN** any chip is opened at 390 px width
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
