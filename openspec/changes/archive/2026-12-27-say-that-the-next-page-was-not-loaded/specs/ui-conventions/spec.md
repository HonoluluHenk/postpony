# Spec Delta

## MODIFIED Requirements

### Requirement: A page or sort order without an answer says that it could not be loaded

When a followed link, a new sort order of the Proposed Dates or a form that leads to the next page gets no answer within 60 seconds, the page's error area SHALL show an alert in the page's language: "The page could not be loaded. Check your connection and try again." A lost connection SHALL show the same. The next page or sort order that loads SHALL remove it. A request that ends because the user leaves the page, and one replaced by another page or sort order, SHALL show no alert.

#### Scenario: Connection lost while following a link

- **WHEN** a user follows the link to the start page and the connection is lost
- **THEN** the alert is shown and announced

#### Scenario: No answer in time

- **WHEN** the server does not answer a followed link or a new sort order within 60 seconds
- **THEN** the same alert is shown

#### Scenario: Trying again

- **WHEN** the user follows the link or chooses the sort order again and it loads
- **THEN** the new page or order is shown and the alert is gone

#### Scenario: Another page chosen meanwhile

- **WHEN** a user follows a second link while the first one still loads, the second page shows, and the first request then fails
- **THEN** no alert is shown

#### Scenario: Connection lost while choosing a Match

- **WHEN** a captain chooses "Select" on a Match in the create wizard and the connection is lost
- **THEN** the same alert is shown, and focus is still on that "Select"
