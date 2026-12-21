## Purpose

Voting lets Participants signal availability on Proposed Dates (Yes / No / IfNecessary) and lets the two captains steer which dates are polled, accepted, and finally confirmed. It is where the Organizer's symmetric votable flag (Hide and Show), the Opponent Captain's per-team Votable and Accepted, the tallies, and the confirm/reopen lifecycle meet. How each page presents these is defined in organizer-page, opponent-page and join-page.

## Requirements

### Requirement: A vote is per participant per Proposed Date

A Vote SHALL record one Proposed Date, one Participant, and one value: `Yes`, `No`, or `IfNecessary`. There SHALL be at most one Vote per Participant per Proposed Date; re-voting SHALL update the existing Vote instead of adding a second.

#### Scenario: First vote

- **WHEN** a Participant votes `Yes` on a Proposed Date
- **THEN** one Vote of type `Yes` is recorded for that Participant and date

#### Scenario: Re-vote updates

- **WHEN** a Participant who already voted on a date submits a different value
- **THEN** their single Vote is updated to the new value, not duplicated

#### Scenario: IfNecessary value

- **WHEN** a Participant chooses "if necessary" / "notfalls"
- **THEN** their Vote is recorded as `IfNecessary`, distinct from `Yes`, `No`, and an abstention

### Requirement: Votability of Proposed Dates

A Proposed Date SHALL be `votable` (on by default) to appear in either team's poll; a non-votable date SHALL be hidden from both polls and SHALL NOT be confirmable. The Organizer turns the flag off with "Hide" and back on with "Show". A date that is not votable SHALL NOT be shown in any poll even if the Opponent Captain left its Opponent Votable on. The flag SHALL NOT be changeable while the Postponement is `Confirmed`.

#### Scenario: Organizer hides a date

- **WHEN** the Organizer chooses "Hide" on a date
- **THEN** the date disappears from both teams' polls
- **AND** the date cannot be confirmed

#### Scenario: Organizer shows a date again

- **WHEN** the Organizer chooses "Show" on a hidden date
- **THEN** the date is polled again by the teams it was not separately excluded from

### Requirement: Opponent Votable per team

The Opponent Captain SHALL have a per-date Opponent Votable switch (on by default) controlling only whether their own team may vote on that date. Turning it off SHALL remove the date from the Opponent Captain's team's poll only — the Organizer's `votable` flag stays untouched — and SHALL block confirmation. The switch SHALL be a no-op on a date the Organizer has hidden, and SHALL be refused while the Postponement is `Confirmed`.

#### Scenario: Opponent takes a date out of their poll

- **WHEN** the Opponent Captain turns Opponent Votable off on a votable date
- **THEN** the date is hidden from their own team's poll only
- **AND** the Organizer's `votable` flag is unchanged
- **AND** the date cannot be confirmed

#### Scenario: Opponent switch on a hidden date

- **WHEN** the Opponent Captain toggles Opponent Votable on a date the Organizer has hidden
- **THEN** nothing changes

### Requirement: Accepted dates are confirmable

The Opponent Captain SHALL mark a Proposed Date Accepted (off by default) after their team has voted; the Organizer confirming the new date SHALL be restricted to dates that are `votable`, remain in the opponent team's poll (Opponent Votable), and are Accepted. Accepted SHALL NOT be changeable while the Postponement is `Confirmed`, so the confirmed date cannot be un-accepted.

#### Scenario: Confirmation requires accepted

- **WHEN** the Organizer confirms a date
- **THEN** the confirmation succeeds only if the date is votable, Opponent Votable, and Accepted
- **AND** an invalid confirmation is a no-op with a clear message

#### Scenario: Opponent accepts a date

- **WHEN** the Opponent Captain turns Accepted on for a date
- **THEN** the date becomes confirmable (provided it is votable and in the opponent team's poll)

#### Scenario: Accepted once Confirmed

- **WHEN** a request to change Accepted reaches a Confirmed Postponement
- **THEN** it is refused and the flag stays as it was

### Requirement: Tally per date

The system SHALL aggregate Votes per Proposed Date into per-value counts (Yes / No / IfNecessary), optionally separately per team.

#### Scenario: Tally counts votes

- **WHEN** Votes exist on a date
- **THEN** the tally shows Yes, No, and IfNecessary counts for that date
- **AND** per-team tallies are available where the view is team-scoped

### Requirement: Confirm and reopen

Confirming a Proposed Date SHALL lock it: sets `confirmedProposedDateId` and moves the Postponement to `Confirmed`. Reopening a Confirmed Postponement SHALL return it to `Voting`, increment `reopenCount`, and preserve history, Votes, and flags (see postponement).

#### Scenario: Confirm success

- **WHEN** the Organizer confirms a valid (votable, Opponent Votable, Accepted) date
- **THEN** the Postponement is `Confirmed` with that date as the confirmed id

#### Scenario: Confirm is a no-op otherwise

- **WHEN** the Organizer confirms a date that is not votable, not in the opponent team's poll, or not Accepted
- **THEN** nothing changes and a message says a date can be confirmed once the Opponent Captain has accepted it and neither side has hidden it

#### Scenario: Reopen after confirm

- **WHEN** the Organizer reopens a Confirmed Postponement
- **THEN** voting is re-enabled and the previous confirmed date remains as history

### Requirement: Who sees whose Votes

Each role SHALL see Votes only as far as it needs them. The Organizer SHALL see their own team's Votes on every Proposed Date and both teams' Votes by Player. The Opponent Captain SHALL see only their own team's tally per date, and their team's Votes by name on the confirmed date. A Participant SHALL see only their own team's tally. A Player without any Vote SHALL stay identifiable as not joined wherever Votes are listed by name.

#### Scenario: Organizer sees own team per date

- **WHEN** the Organizer views a Proposed Date
- **THEN** their own team's Votes on it are shown, with the number of Players who voted out of the team's total

#### Scenario: Opponent's Votes by name appear once

- **WHEN** the Organizer wants the opponent team's Votes by name
- **THEN** they find them only in "Votes by player", not on the date rows

#### Scenario: Participant sees own team only

- **WHEN** a Participant views the vote summary
- **THEN** it counts only their own team's Votes

#### Scenario: Non-voters stay identifiable

- **WHEN** a Player has never voted
- **THEN** lists of Votes by name mark them as not joined

### Requirement: Meaning of a Vote never rests on colour alone

Wherever a Vote is shown as a dot, its shape SHALL back up its colour (WCAG 1.4.1): Yes solid, If necessary half-filled, No a ring, no Vote a thin ring; and the Vote SHALL also be available as text to assistive technology.

#### Scenario: Dots without colour

- **WHEN** a user who cannot tell the colours apart looks at a row of vote dots
- **THEN** the four states are still distinguishable by shape

#### Scenario: Dots for a screen reader

- **WHEN** a screen-reader user reaches a row of vote dots
- **THEN** they hear the counts as text, for example "1 yes, 0 if necessary, 0 no"
