## ADDED Requirements

### Requirement: A page of an older build is loaded anew

When a page that an older build rendered sends its next request inside the app, the browser SHALL load the page of the running build. A followed link or a new sort order SHALL open the page or order asked for. A change SHALL be carried out before the page loads anew. A page of the running build SHALL NOT be reloaded for this reason.

#### Scenario: New sort order in an old tab

- **WHEN** a new build was deployed while a captain page was open, and the captain chooses another sort order
- **THEN** the page of the running build loads and shows the dates in that order
- **AND** no part of the page appears twice

#### Scenario: Change in an old tab

- **WHEN** a new build was deployed while the Organizer page was open, and the Organizer hides a Proposed Date
- **THEN** the date is hidden and the page of the running build loads

#### Scenario: Tab of the running build

- **WHEN** a captain chooses another sort order on a page of the running build
- **THEN** only the list changes and the page does not reload
