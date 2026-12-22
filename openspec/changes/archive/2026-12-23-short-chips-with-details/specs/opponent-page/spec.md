# Spec Delta

## ADDED Requirements

### Requirement: Opponent sees both teams' Clashes

The opponent page SHALL show the team schedule result of both teams on each Proposed Date, in the same chip and popup as the Organizer page (clash-check), in Voting and in the Confirmed history alike. It SHALL show no Venue Occupancy chip.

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

## REMOVED Requirements

### Requirement: Opponent sees own team's clash lines

**Reason**: The click-tt schedules are public, so nothing is gained by hiding the Organizer's team's Clashes, and both captains should judge a date on the same facts (user decision, 2026-12-22; ADR-0026, dated note).

**Migration**: "Opponent sees both teams' Clashes" replaces it. No stored data changes.
