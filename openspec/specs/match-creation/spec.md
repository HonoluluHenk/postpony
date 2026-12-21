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

### Requirement: Matches step lists every Match

The matches step SHALL list all Matches of the chosen team, played ones included, as a table with the date (weekday in the Locale's abbreviation), the time, the home team, the guest team, a note and a "Select" button. Every row SHALL carry a filled "Select" (a list of equal choices; see ui-conventions), whose accessible name includes the two teams and the date.

#### Scenario: German weekdays

- **WHEN** the matches step is shown with the Locale de-CH
- **THEN** the weekday abbreviations are German ("Do", "Di"), not click-tt's or English ones

#### Scenario: Each Select is named for its Match

- **WHEN** a screen-reader user moves through the Select buttons
- **THEN** each is announced with its Match, for example "Select Thun – Port, Sa 12.12.2026"

### Requirement: Postponed and untimed Matches are labelled

The scraper SHALL read click-tt's markers after the time into typed facts, never leaving them in the time: "v" (also within "t/v") marks a Match as postponed, shown as a "Postponed" / "Verschoben" label next to the time; a lone "t" (home right exchanged) SHALL NOT be shown. A click-tt time of `00:00` means the time is not set: the list SHALL show a dash instead, named "time not set" / "Zeit noch offen" for assistive technology, and SHALL never show "00:00".

#### Scenario: Postponed Match

- **WHEN** click-tt lists a Match as "16:00 v"
- **THEN** the row shows the time 16:00 with the label "Postponed" and never the raw "v"

#### Scenario: Match without a time

- **WHEN** click-tt lists a Match with the time `00:00`
- **THEN** the time cell shows no "00:00" and is announced as "time not set"
- **AND** picking the Match creates a Postponement whose original date has no time

### Requirement: Matches whose Planning Window has ended are marked

A Match whose Planning Window has already ended SHALL carry a short label in its row ("Too late" / "Vorbei") whose long text ("4-week window ended" / "4-Wochen-Fenster abgelaufen") is a tooltip reachable by hover and keyboard focus, and the accessible description of both the label and the row's "Select". The rule SHALL be the Planning Window rule of proposed-dates. The Match SHALL stay selectable.

#### Scenario: Match long past

- **WHEN** the matches step lists a Match played more than 4 weeks ago
- **THEN** its row shows the "Too late" label and its "Select" is described by "4-week window ended"
- **AND** the Match can still be selected

#### Scenario: Match inside its window

- **WHEN** a Match's Planning Window is still open
- **THEN** its row shows no such label

### Requirement: Matches step on phones

On a phone-width screen each Match SHALL take a compact row of two lines (date and time; home – guest with "Select"), without per-field labels and without horizontal scrolling, while remaining a real table for assistive technology. A third line for long team names or for the "Too late" label is acceptable.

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

A Scrape Failure — a transient failure to fetch or parse click-tt.ch data (an upstream error such as a 503, or an unreachable host) — SHALL be shown to the Organizer inline on the wizard step with a retry control, not as a generic error page. Non-transient failures (internal errors, missing parameters) SHALL be logged silently.

#### Scenario: Upstream failure on a wizard step

- **WHEN** click-tt reports an error while the wizard fetches a step's options
- **THEN** the step shows the transient-error message inline
- **AND** a retry control lets the Organizer re-run the fetch

#### Scenario: Host unreachable

- **WHEN** the click-tt host is unreachable during a wizard fetch
- **THEN** the step shows the transient-error message inline with a retry control

#### Scenario: Internal failure stays silent

- **WHEN** scraping fails for a non-transient reason (internal error, missing parameter)
- **THEN** the failure is only logged, not shown to the Organizer

### Requirement: Official match creation replaces the legacy two-path flow

There SHALL be no user-facing "Edit an Existing Postponement" or manually-typed Match creation flow; match creation exists only through the match-finding wizard.

#### Scenario: No legacy entry points

- **WHEN** a user visits the app
- **THEN** they can only create a Postponement through the match-finding wizard
- **AND** no legacy typed-creation or edit-existing entry point is offered
