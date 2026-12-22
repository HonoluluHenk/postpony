# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
