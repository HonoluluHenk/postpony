# app-version Specification

## Purpose

The app version tells which build a page comes from, so that a screenshot sent with a bug report is enough to find the code that was running.

## Requirements

### Requirement: Every page shows the version at the top and at the bottom

Every page, error pages included, SHALL show the version in the site header and in the site footer to every visitor, on production too. Both places SHALL show the same text, in every Locale. The version in the header SHALL be plain text.

#### Scenario: Start page

- **WHEN** a visitor opens the start page
- **THEN** the header and the footer both show the version

#### Scenario: Error page

- **WHEN** a visitor opens a link to a Postponement that does not exist
- **THEN** the error page shows the version in the header and in the footer

#### Scenario: Boosted navigation

- **WHEN** a visitor follows a boosted link to another page
- **THEN** the version is still shown in the header and in the footer

### Requirement: The version identifies the build

A release SHALL show `v` and its version number. A development build SHALL also show the first 7 characters of its commit hash in parentheses. When the commit is not known, a development build SHALL show the version number alone.

#### Scenario: Release

- **WHEN** the running build is release 1.1.0
- **THEN** the version reads "v1.1.0"

#### Scenario: Development build

- **WHEN** the running build is version 1.1.0-dev, built from a commit whose hash starts with 878b182
- **THEN** the version reads "v1.1.0-dev (878b182)"

#### Scenario: Commit not known

- **WHEN** the running build is version 1.1.0-dev and its commit is not known
- **THEN** the version reads "v1.1.0-dev"

### Requirement: The version in the footer links to its code

The version in the footer SHALL be a link to the public GitHub repository that opens in the same tab. A release SHALL link to the page of its tag, a development build to the page of its commit, and a development build whose commit is not known to the repository's start page. The link's accessible name SHALL start with the visible version and name GitHub, in the page's language. Following the link SHALL NOT pass the address of the page to GitHub.

#### Scenario: Release link

- **WHEN** a visitor follows the footer version of release 1.1.0
- **THEN** the page of the tag `v1.1.0` opens in the same tab

#### Scenario: Development build link

- **WHEN** a visitor follows the footer version of a development build with a known commit
- **THEN** the page of that commit opens in the same tab

#### Scenario: Link without a known commit

- **WHEN** a visitor follows the footer version of a development build whose commit is not known
- **THEN** the repository's start page opens in the same tab

#### Scenario: Screen reader

- **WHEN** a screen-reader user reaches the footer link on a German page of release 1.1.0
- **THEN** its name is "v1.1.0 auf GitHub"

### Requirement: The version leaves the header row intact

The version in the header SHALL sit beside the logo where the row has room for it and directly under the logo otherwise. It SHALL NOT move the language select off the logo's row, be cut off, or make the page scroll horizontally, from 360 px width.

#### Scenario: Phone, development build

- **WHEN** a page of a development build is shown at 360 px or 390 px width
- **THEN** the version is under the logo and starts on the logo's left edge
- **AND** the language select is vertically centred on the logo, on the logo's row

#### Scenario: Phone, release

- **WHEN** a page of release 1.1.0 is shown at 390 px width
- **THEN** the version is on the logo's row, between the logo and the language select
- **AND** at 360 px width it is under the logo, on the logo's left edge

#### Scenario: Desktop

- **WHEN** a page is shown at 1280 px width
- **THEN** the version is on the logo's row, between the logo and the language select
