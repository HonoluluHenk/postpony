## Purpose

Match creation is the path from the start page through the match-finding wizard to a new Postponement: the Organizer walks from league through group and team to a Match scraped from click-tt.ch, and the scraper snapshots the team identities and home-club Venues onto the Postponement. An offline Fixture Mode swaps the network for local HTML files so tests run deterministically.

## Requirements

### Requirement: Start page

The start page SHALL consist of one line that says what the app does, as the page's only `h1` ("Find a date both teams can make for your postponed match."), and one filled button that opens the match-finding wizard. The product name SHALL appear once, in the logo; no heading repeats it. The button SHALL NOT be wrapped in a navigation landmark of its own.

#### Scenario: A visitor opens the app

- **WHEN** a visitor opens the start page
- **THEN** they see the one-line summary as the heading and one filled button to find their Match
- **AND** no heading contains the product name

### Requirement: Scrape-only match creation

A Match for a new Postponement SHALL always be picked from scraped click-tt.ch data; there SHALL be no path that creates a Postponement by typing a Match's teams and time by hand (ADR-0024, superseding the two-path creation of ADR-0017).

#### Scenario: Organizer picks a match from the wizard

- **WHEN** an Organizer creates a new Postponement
- **THEN** they select a league, a group, a team and one of that team's scheduled Matches from scraped click-tt data
- **AND** the Postponement is created bound to that Match with its team identities snapshotted

### Requirement: Wizard steps

The match-finding wizard SHALL offer the pick steps in order: leagues, groups, teams, then matches. Each step SHALL carry one page title that names its task ("Choose your league", "Choose your group", "Choose your team", "Choose the match to reschedule") and no content heading or table caption that repeats it. The final Match pick SHALL create the Postponement and lead to its Organizer page.

#### Scenario: Full walk

- **WHEN** an Organizer follows the wizard from the start page
- **THEN** the steps lead them from leagues through groups and teams to a Match
- **AND** picking the Match creates the Postponement and opens its Organizer page

#### Scenario: One title per step

- **WHEN** any wizard step is shown
- **THEN** the page has exactly one `h1`, naming the step, and no second heading with the same text

### Requirement: Selection Window

A Match SHALL be in the Selection Window, a league rule, when its original date is today or later. Only the day counts: a Match earlier today is still in the Selection Window. Only a Match in the Selection Window can be postponed.

#### Scenario: Match today

- **WHEN** a Match's original date is today, at a time already past
- **THEN** the Match is in the Selection Window

#### Scenario: Match yesterday

- **WHEN** a Match's original date is yesterday
- **THEN** the Match is not in the Selection Window

#### Scenario: Match today on the half-year's last day

- **WHEN** today is 31.12.2027 and a Match's original date is 31.12.2027
- **THEN** the Match is in the Selection Window and is listed
- **AND** its Postponement opens with the Planning Window already ended (see proposed-dates)

### Requirement: Matches step lists the Matches in the Selection Window

The matches step SHALL list only the Matches of the chosen team that are in the Selection Window, as a table with the date (weekday in the Locale's abbreviation), the time, the home team, the guest team and a "Select" button. Every row SHALL carry a filled "Select" (a list of equal choices; see ui-conventions), whose accessible name includes the two teams and the date. The list SHALL be the same in the initial render and in every partial update.

#### Scenario: Played Matches are not listed

- **WHEN** the chosen team has Matches before today and Matches from today on
- **THEN** the table lists only the Matches from today on
- **AND** no row carries a "Too late" label and the table has no Note column

#### Scenario: German weekdays

- **WHEN** the matches step is shown with the Locale de-CH
- **THEN** the weekday abbreviations are German ("Do", "Di"), not click-tt's or English ones

#### Scenario: Each Select is named for its Match

- **WHEN** a screen-reader user moves through the Select buttons
- **THEN** each is announced with its Match, for example "Select Thun – Port, Sa 16.01.2027"

### Requirement: No Match in the Selection Window

When the chosen team has no Match in the Selection Window, the matches step SHALL show one sentence instead of the table: "This team has no upcoming matches to postpone." / "Diese Mannschaft hat keine anstehenden Spiele zum Verschieben." The "Back" link SHALL stay.

#### Scenario: Season over

- **WHEN** every Match of the chosen team is before today
- **THEN** the step shows the sentence and no table
- **AND** the "Back" link leads to the teams step

### Requirement: Server refuses a Match outside the Selection Window

The server SHALL refuse to create a Postponement for a Match that is not in the Selection Window, whatever the request carries. It SHALL create nothing and answer with a refusal message that says the Match was played and how to get back to the Matches still listed. A partial request SHALL show the message in the page's error area.

#### Scenario: Stale tab picks yesterday's Match

- **WHEN** a matches step opened yesterday submits "Select" for a Match dated yesterday
- **THEN** no Postponement is created
- **AND** the page shows "This match has already been played and can't be postponed. Reload the page to see the matches you can still postpone." ("Dieses Spiel wurde schon gespielt und kann nicht verschoben werden. Lade die Seite neu, um die Spiele zu sehen, die du noch verschieben kannst.")

### Requirement: Postponed and untimed Matches are labelled

The scraper SHALL read click-tt's markers after the time into typed facts, never leaving them in the time: "v" (also within "t/v") marks a Match as postponed, shown as a "Postponed" / "Verschoben" label next to the time; a lone "t" (home right exchanged) SHALL NOT be shown. A click-tt time of `00:00` means the time is not set: the list SHALL show a dash instead, named "time not set" / "Zeit noch offen" for assistive technology, and SHALL never show "00:00".

#### Scenario: Postponed Match

- **WHEN** click-tt lists a Match as "16:00 v"
- **THEN** the row shows the time 16:00 with the label "Postponed" and never the raw "v"

#### Scenario: Match without a time

- **WHEN** click-tt lists a Match with the time `00:00`
- **THEN** the time cell shows no "00:00" and is announced as "time not set"
- **AND** picking the Match creates a Postponement whose original date has no time

### Requirement: Matches step on phones

On a phone-width screen each Match SHALL take a compact row of two lines (date and time; home – guest with "Select"), without per-field labels and without horizontal scrolling, while remaining a real table for assistive technology. A third line for long team names is acceptable.

#### Scenario: Phone at 390 px

- **WHEN** the matches step is shown at 390 px width
- **THEN** every Match takes two lines with "Select" on the teams' line
- **AND** the table's cells keep their table roles and the page does not scroll horizontally

### Requirement: click-tt Team Identity snapshot

Every created Postponement SHALL persist the three-part click-tt address of each team — `championship`, `group`, `teamtable` (ADR-0022) — so the scraper can re-fetch that team's schedule for clash checks later.

#### Scenario: Team identity stored per team

- **WHEN** a Postponement is created from a scraped Match
- **THEN** `homeTeamIdentity` and `guestTeamIdentity` each carry championship, group and teamtable

#### Scenario: Venues are snapshotted and locked

- **WHEN** a Postponement is created
- **THEN** the home club's Venues (venueNumber, name, address, postalCode, city) are snapshotted onto it
- **AND** the Venue set is locked thereafter: a Proposed Date may reference one by number, but the Venue list itself is never edited

### Requirement: Fixture Mode

The scraper SHALL support an offline Fixture Mode, activated by the configuration `APP_CLICK_TT_FIXTURES_DIR`, in which it reads local HTML files instead of the click-tt.ch network. It SHALL be used by end-to-end tests so they run deterministically without network access.

#### Scenario: Fixtures directory configured

- **WHEN** `APP_CLICK_TT_FIXTURES_DIR` points at a fixtures directory
- **THEN** all scrapes in the wizard read from those local HTML files
- **AND** no network requests to click-tt.ch are made

### Requirement: Scrape failures are retryable and shown inline

A Scrape Failure — a transient failure to fetch or parse click-tt.ch data (an upstream error such as a 503, an unreachable host, or a host that does not answer within the time limit, 10 seconds by default) — SHALL be shown to the Organizer inline on the wizard step with a retry control, not as a generic error page. Non-transient failures (internal errors, missing parameters) SHALL be logged silently.

#### Scenario: Upstream failure on a wizard step

- **WHEN** click-tt reports an error while the wizard fetches a step's options
- **THEN** the step shows the transient-error message inline
- **AND** a retry control lets the Organizer re-run the fetch

#### Scenario: Host unreachable

- **WHEN** the click-tt host is unreachable during a wizard fetch
- **THEN** the step shows the transient-error message inline with a retry control

#### Scenario: Host does not answer in time

- **WHEN** click-tt does not deliver a complete answer to a wizard fetch within the time limit
- **THEN** the fetch is abandoned at the limit
- **AND** the step shows the same message as for an unreachable host ("click-tt.ch could not be reached. Try again later."), inline with a retry control

#### Scenario: Internal failure stays silent

- **WHEN** scraping fails for a non-transient reason (internal error, missing parameter)
- **THEN** the failure is only logged, not shown to the Organizer

### Requirement: Official match creation replaces the legacy two-path flow

There SHALL be no user-facing "Edit an Existing Postponement" or manually-typed Match creation flow; match creation exists only through the match-finding wizard.

#### Scenario: No legacy entry points

- **WHEN** a user visits the app
- **THEN** they can only create a Postponement through the match-finding wizard
- **AND** no legacy typed-creation or edit-existing entry point is offered
