# 01: Bound the click-tt.ch fetch with a timeout

**What to build:** `fetchHtml` (`src/lib/click-tt-scraper.ts`) calls `fetch(url, …)` without a timeout, so a hanging click-tt.ch response stalls the scrape wizard, the Clash check and the Venue Occupancy scrape until the platform gives up. `CODING_STANDARDS.md` (*Trust boundaries*) requires a timeout on every external call. Add one and keep the failure on the existing transient-error path (retryable UI message, `warn` log line).

**Blocked by:** None.

**Status:** needs-triage

- [ ] Pass `signal: AbortSignal.timeout(<ms>)` to the `fetch` in `fetchHtml`; the limit is a named config value (`src/config.ts`) with a unit in its name, defaulting to a few seconds.
- [ ] Classify the timeout as transient: `AbortSignal.timeout` rejects with a `DOMException` named `TimeoutError`, not the `TypeError` that `transientScrapeErrorKey` (`src/lib/scrape-errors.ts`) recognises today. Without this, a timeout logs at `error` and is rethrown as a likely bug.
- [ ] `logScrapeFailure` logs the timeout with the URL and the limit, so the log line alone shows that click-tt.ch was slow.
- [ ] Unit tests: a fetch that never settles fails within the limit (fake timers or an injected short limit) and maps to `scrape_error_unreachable`; the fixture mode is unaffected.
- [ ] Confirm the same signal works on the Worker runtime (`npm run worker:smoke`).
- [ ] `npm run verify` green.

## Comments

- Found while adopting the ai-notebook coding standards (2026-12-20).
