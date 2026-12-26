# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: One page column and one left edge

Every page SHALL lay its content out in one column, designed for a 390 px wide phone and centred at one shared page width on wider screens, with no sidebar. The site header and footer SHALL sit in that column: the logo, the page title, the content and the footer text start on the same left edge, and the language select ends on the content's right edge. No page SHALL scroll horizontally from 320 px width.

#### Scenario: Desktop

- **WHEN** the start page or the Organizer page is shown at 1280 px width
- **THEN** the logo, the `h1`, the first content element and the footer text share one left edge
- **AND** the language select ends on the content's right edge

#### Scenario: Phone

- **WHEN** any page is shown at 320 px or 390 px width
- **THEN** it does not scroll horizontally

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
