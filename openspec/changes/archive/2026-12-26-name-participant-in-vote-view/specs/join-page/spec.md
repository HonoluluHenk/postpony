## MODIFIED Requirements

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
