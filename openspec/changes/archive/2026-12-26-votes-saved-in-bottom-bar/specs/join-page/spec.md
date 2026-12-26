# Spec Delta

## MODIFIED Requirements

### Requirement: Votes save at once

A change of a vote option SHALL be saved at once, without a submit button. The page SHALL say "Votes saved" as a status, and focus SHALL return to the option used without the page scrolling. Without JavaScript a "Save votes" button SHALL submit the form instead.

#### Scenario: Voting

- **WHEN** a Participant selects "If necessary" on a date
- **THEN** the Vote is saved without a further click, "Votes saved" is announced, and focus is still on that option

#### Scenario: Without JavaScript

- **WHEN** a Participant without JavaScript selects options and chooses "Save votes"
- **THEN** the Votes are saved and shown as saved on the returned page, with "Votes saved" in view

## ADDED Requirements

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
