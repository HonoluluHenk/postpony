# Spec Delta

## MODIFIED Requirements

### Requirement: The version leaves the header row intact

The version in the header SHALL sit beside the logo where the row has room for it and directly under the logo otherwise. It SHALL NOT move the language select off the logo's row, be cut off, or make the page scroll horizontally, from 320 px width.

#### Scenario: Phone, development build

- **WHEN** a page of a development build is shown at 320 px or 390 px width
- **THEN** the version is under the logo and starts on the logo's left edge
- **AND** the language select is vertically centred on the logo, on the logo's row

#### Scenario: Phone, release

- **WHEN** a page of release 1.1.0 is shown at 390 px width
- **THEN** the version is on the logo's row, between the logo and the language select
- **AND** at 320 px width it is under the logo, on the logo's left edge

#### Scenario: Desktop

- **WHEN** a page is shown at 1280 px width
- **THEN** the version is on the logo's row, between the logo and the language select
