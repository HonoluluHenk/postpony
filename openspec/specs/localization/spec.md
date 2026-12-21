## Purpose

Localization resolves the user-facing language per request — one of de-CH, fr-CH, it-CH, en-US — and drives translations, date/time input grammar, and formatting. fr-CH and it-CH reuse the English UI text (ADR-0016). All user-facing strings live in locale files that must be kept in sync and follow the copy rules of the UI direction (ADR-0030, `docs/ux-guidelines.md`).

## Requirements

### Requirement: Locale set and resolution order

The supported Locales SHALL be `de-CH | fr-CH | it-CH | en-US` with default `de-CH`. The Locale for a request SHALL be resolved in exactly this order: explicit `?lang=` query parameter, then the `lang` cookie, then the `Accept-Language` header prefix mapping.

#### Scenario: Query parameter wins

- **WHEN** a request carries `?lang=en-US`
- **THEN** the Locale is en-US regardless of cookie or header

#### Scenario: Cookie is next

- **WHEN** a request has no `?lang=` parameter but has a `lang` cookie
- **THEN** the cookie value selects the Locale

#### Scenario: Header last

- **WHEN** a request has neither a `?lang=` parameter nor a `lang` cookie
- **THEN** the Locale is derived from the `Accept-Language` header's prefix

#### Scenario: Invalid query or cookie value ignored

- **WHEN** the `?lang=` parameter or cookie holds a value that is not a supported Locale
- **THEN** the value is ignored and resolution falls back to the next source

### Requirement: fr-CH and it-CH reuse English text

fr-CH and it-CH SHALL display the English UI text (ADR-0016); only de-CH and en-US carry distinct translations. Because French and Italian speakers read it too, the English text SHALL stay short and plain.

#### Scenario: Italian request shows English

- **WHEN** the resolved Locale is it-CH
- **THEN** the user sees the English UI text

### Requirement: Date/time input grammar follows the locale

Date/time input and formatting SHALL follow the Locale's grammar for parsing and display, with validation going through a strict ISO string so invalid dates are caught rather than balanced (the "Temporal object form balances invalid dates" pitfall). A date picker SHALL read and write a field's value in the Locale's order of day and month.

#### Scenario: Locale-aware parsing and formatting

- **WHEN** a date/time is entered or displayed
- **THEN** parsing and formatting use the resolved Locale's conventions
- **AND** invalid dates are rejected, never silently rebalanced

#### Scenario: German date stays day-first in the picker

- **WHEN** a German page prefills a date field with "11.02.2027" and the user opens its date picker
- **THEN** the picker shows 11 February, not 2 November

### Requirement: Date fields show the expected format in words

An empty date or time field SHALL show the expected format as a readable hint, never as raw format tokens: "TT.MM.JJJJ" for de-CH, "MM/DD/YYYY" for en-US, and "DD.MM.YYYY" for fr-CH and it-CH, which use the day-first order spelled in English letters. An error for an unparsable date SHALL name the same hint.

#### Scenario: German hint

- **WHEN** an empty date field is shown with the Locale de-CH
- **THEN** its placeholder reads "TT.MM.JJJJ"

#### Scenario: French hint

- **WHEN** an empty date field is shown with the Locale fr-CH
- **THEN** its placeholder reads "DD.MM.YYYY", not "MM/DD/YYYY"

#### Scenario: Error names the format

- **WHEN** a user submits a date that cannot be parsed
- **THEN** the error says how to enter it, for example "Gib das Datum als TT.MM.JJJJ ein"

### Requirement: One date format per page

A page SHALL show its dates in one format. The Organizer page, the opponent page's date rows and heads, and the join pages SHALL use the date-row format: weekday abbreviation in the Locale, day and month, time, year ("Th January 14 8:00 PM 2027" / "Do 14. Januar 20:00 2027"). A date whose time is not set SHALL show the date alone, with no made-up midnight. Weekday abbreviations SHALL always come from the Locale, never from click-tt.

#### Scenario: Head and rows read alike

- **WHEN** a Participant looks at the vote page
- **THEN** the original date in the head and the dates of the Proposed Dates use the same format

#### Scenario: Original date without a time

- **WHEN** the Match's original start has no time
- **THEN** every head shows the date alone, for example "Th January 14 2027"

### Requirement: Translations are centralized and kept in sync

All user-facing strings SHALL come from the locale files (`src/locales/en.json` and `src/locales/de.json`) under translation keys derived from `en.json`; de-CH is the live German Locale, other German-speaking variants reuse it. Adding a user-facing string SHALL add the key to both files so they never drift, and a string that is no longer used SHALL be deleted from both. Accessible names, the logo link's included, SHALL be translated too.

#### Scenario: New string added to both locales

- **WHEN** a user-facing string is introduced
- **THEN** the key exists in `en.json` and `de.json`

#### Scenario: Accessible name in German

- **WHEN** a German page is read by a screen reader
- **THEN** the logo link is announced in German ("PostPony Startseite")

### Requirement: Copy rules

UI text in both locale files SHALL contain no exclamation marks and no "please" / "bitte" filler, and German SHALL address the user informally ("du"), never with "Sie", "Ihr" or "Ihnen". An automated check SHALL fail on a violation of any of these three rules.

#### Scenario: Informal address in German

- **WHEN** German instructions or messages are written
- **THEN** they address the user informally ("du"), never formally ("Sie")

#### Scenario: Exclamation mark is caught

- **WHEN** a string with an exclamation mark, or a German string with a formal form of address, is added to a locale file
- **THEN** the automated locale check fails, unless that exact phrase is on its explicit allowlist

#### Scenario: Status feedback stays short

- **WHEN** a Participant's Votes are saved
- **THEN** the page says "Votes saved" / "Stimmen gespeichert", without an exclamation mark

### Requirement: Sentence case and one word per concept

Buttons, headings and labels SHALL use sentence case, glossary terms included ("Proposed dates"). One concept SHALL have one word across pages and roles: in German the Opponent Captain's acceptance is "angenommen" everywhere and reopening is "wieder öffnen".

#### Scenario: Glossary term in a heading

- **WHEN** a heading names Proposed Dates
- **THEN** it reads "Proposed dates", not "Proposed Dates"

#### Scenario: Same word on both captains' pages

- **WHEN** the Opponent Captain has accepted a date
- **THEN** the German opponent page labels the toggle "Angenommen" and the German Organizer page says "Gegner-Kapitän: angenommen"
