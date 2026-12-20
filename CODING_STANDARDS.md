# Coding standards

Judgement calls a reviewer checks in the diff. Rules a linter, `tsc` or a test can enforce belong there instead (`npm run lint`).

## Errors and logging

- **A swallowed error logs its cause.** A `catch` that turns an error into a UI message, a fallback value or a state flag logs the original message through `logger` (`src/lib/logger.ts`): `warn` for an expected failure, `error` for a likely bug. The log line carries enough to likely reproduce the failure: the error message and its `cause` (stack for `error`), the operation and its inputs (URL or route, ids such as the session id, the relevant parameters and state, e.g. team, status, dates). Never log secrets: organizer password, invitation token, session cookies. In production the Worker log is the only place the cause survives (arc42 §8.8). Example: `logScrapeFailure` (`src/lib/scrape-errors.ts`) at the catches in `src/lib/clash-check.ts`. Exempt: parse helpers that return a fallback for malformed input (`temporal-utils.ts`, `queryParam`); there the failure is the answer.
