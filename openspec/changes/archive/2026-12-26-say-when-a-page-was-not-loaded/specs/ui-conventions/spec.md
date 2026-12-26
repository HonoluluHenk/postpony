## ADDED Requirements

### Requirement: A page or sort order without an answer says that it could not be loaded

When a followed link inside the app or a new sort order of the Proposed Dates gets no answer within 60 seconds or cannot reach the server, the page's error area SHALL show an alert in the page's language: "The page could not be loaded. Check your connection and try again." The next page or sort order that loads SHALL remove it. A request that ends because the user leaves the page, and one the user no longer waits for because they chose another page or sort order, SHALL show no alert.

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

### Requirement: A page or sort order without an answer leaves the page as it was

After a followed link or a new sort order without an answer, the page, its address and what the user typed SHALL stay as they were, and focus SHALL stay on the control used. The selected sort option SHALL be the order the list shows; focus on the sort control SHALL be on that option.

#### Scenario: Typed text

- **WHEN** the Organizer has typed a date, follows the link to the start page, and the connection is lost
- **THEN** the Organizer page and its address stay, and the typed date is still in its field

#### Scenario: Sort option

- **WHEN** a captain's Proposed Dates are sorted by date, the captain chooses "Availability", and the connection is lost
- **THEN** the list keeps its order, and "Date" is selected

#### Scenario: Sorting again by keyboard

- **WHEN** the captain chose the order with an arrow key, the connection was lost, and they press the same key again
- **THEN** the new order is requested again
