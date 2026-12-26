# Spec Delta

## MODIFIED Requirements

### Requirement: Refused partial updates show their error

When the server refuses or fails a partial page update, its message SHALL appear as an alert in the page's error area, in the page's language, and the rest of the page SHALL stay as it was. The error area SHALL exist in the initial render of every page. The alert SHALL lie over the page: focus SHALL stay where it was, and nothing on the page SHALL move or scroll. A press on the alert SHALL close it. A field validation error SHALL still show at its field.

#### Scenario: Organizer in a stale tab after a confirm

- **WHEN** the Organizer has two tabs on one Postponement, confirms a date in the first, and chooses "Hide" on a Proposed Date in the second, which still shows the Voting view
- **THEN** the second tab shows an alert "Reopen the postponement to change proposed dates or players."
- **AND** the Proposed Dates and the page head of the second tab are unchanged
- **AND** the automated accessibility check passes

#### Scenario: Opponent Captain in a stale tab after a confirm

- **WHEN** the Opponent Captain's tab still shows the Voting view after the Organizer confirmed a date, and the Opponent Captain marks a Proposed Date Accepted
- **THEN** the tab shows an alert "The postponement is confirmed: you can no longer change proposed dates or players."
- **AND** the Proposed Dates and the head of the tab are not re-rendered
- **AND** after a reload the date is not Accepted
- **AND** the automated accessibility check passes

#### Scenario: Concurrent save conflict

- **WHEN** a captain's partial update loses the race against another save to the same Postponement
- **THEN** the page shows an alert "Another change was saved in the meantime. Reload the page and try your change again."
- **AND** the rest of the page is unchanged

#### Scenario: In the page's language

- **WHEN** the Organizer's page is in German and a partial update is refused because the Postponement is Confirmed
- **THEN** the alert shows the German message

#### Scenario: Unknown Postponement

- **WHEN** a partial update is sent for a Postponement that does not exist
- **THEN** the page shows an alert that the Postponement was not found, and the rest of the page is unchanged

#### Scenario: Next successful update clears the alert

- **WHEN** a partial update after a refusal succeeds
- **THEN** the alert is gone

#### Scenario: Field errors unchanged

- **WHEN** the Organizer submits the single-date form with a date after the Planning Window
- **THEN** the date field is marked invalid and its error is shown at the field, not in the page's error area

#### Scenario: The next tap hits

- **WHEN** the server refuses a Vote and the Participant at once taps another vote option of the same date
- **THEN** that option is selected and its Vote is saved
