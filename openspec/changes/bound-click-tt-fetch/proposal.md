# Proposal

## Why

`fetchHtml` (`src/lib/click-tt-scraper.ts`) calls `fetch` without a timeout. When click-tt.ch accepts the connection and then stays silent, the scrape wizard, the Clash check and the Venue Occupancy scrape hang until the platform gives up, and the Organizer gets no message and no retry control. `CODING_STANDARDS.md` (_Trust boundaries_) requires a timeout on every external call; this is the only external fetch in the app without one.

## What Changes

- Every request to click-tt.ch gets a time limit that covers the whole call, headers and body. Default: 10 000 ms, set by the new config value `click-tt-fetch-timeout-ms` (`APP_CLICK_TT_FETCH_TIMEOUT_MS`).
- A request that runs into the limit is a Scrape Failure of the "host does not answer in time" kind: it takes the existing transient path, with the "click-tt.ch could not be reached" message, the retry control on the wizard step, and `clashDataStale` on a schedule check.
- The failure is logged at `warn` with the URL and the limit, so the log line alone shows that click-tt.ch was slow. Today such an error would be logged at `error` and rethrown as a likely bug.
- GLOSSARY.md "Scrape Failure" already names the case (docs-only commit `b639c84` on `main`).
- The legacy issue `.scratch/scrape-timeout/` is deleted; this change replaces it.

## Non-goals

- No automatic retry: the Organizer retries with the existing control.
- No overall deadline per request. Two paths chain two fetches (club id then venues at match creation; team schedule then club meetings in the home-side re-check), so the worst-case wait is twice the limit.
- No new UI text and no new locale key: the timeout reuses `scrape_error_unreachable`.
- No response validation or size cap for click-tt.ch pages (the rest of the same standards rule).
- No change to Fixture Mode: it reads local files and has no time limit.
- No automated Worker test of the timeout: `npm run worker:smoke` does not reach the scraper. A manual run covers it (design.md).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `match-creation`: requirement "Scrape failures are retryable and shown inline" gains the time limit: a click-tt.ch request that gets no answer within the limit is a Scrape Failure, shown inline with the retry control.
- `clash-check`: requirement "Transient failure never blocks saving" gains the case of a schedule check that gets no answer in time.

## Impact

- `src/config.ts`: new key `click-tt-fetch-timeout-ms`; `.env-template` documents the env var.
- `src/lib/click-tt-scraper.ts` (`fetchHtml`): passes the abort signal and turns a timeout into a typed error.
- `src/lib/errors.ts`: new error class for the timeout.
- `src/lib/scrape-errors.ts` (`transientScrapeErrorKey`): classifies the new error as transient. Callers (`renderScrapeStepError`, `computeClashesForSession`, `computeOwnSideCheck`) need no change.
- Specs: `src/lib/click-tt-scraper.spec.ts`, `src/lib/scrape-errors.spec.ts`.
- Docs: arc42 §3 (context and scope) and §8 (concepts) where they describe the click-tt.ch interface and Scrape Failures.
- No new dependency: `AbortSignal.timeout` is built into Node and workerd.
- ADRs: ADR-0023 (clash auto-deselect: a Scrape Failure never blocks proposing) applies unchanged and now also covers a slow host; ADR-0032 (Worker runtime) is respected, no Node-only import is added. Contradicts none.
