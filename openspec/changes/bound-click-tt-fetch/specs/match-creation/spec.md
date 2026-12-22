# Spec Delta

## MODIFIED Requirements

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
