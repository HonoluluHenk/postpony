# Design

## Context

`fetchHtml` (`src/lib/click-tt-scraper.ts`) is the single place where the app talks to click-tt.ch; all eight scraper functions go through it. In Fixture Mode it returns before the `fetch` and reads local files. Its `fetch` has no signal. See proposal.md for why.

Failures are classified in one place, `transientScrapeErrorKey` (`src/lib/scrape-errors.ts`): `ClickTTError` maps to `scrape_error_click_tt`, `TypeError` (fetch's transport failure) to `scrape_error_unreachable`, anything else is non-transient. Every catch around a scrape already calls it: `renderScrapeStepError` (wizard), `computeClashesForSession` and `computeOwnSideCheck` (`src/lib/clash-check.ts`), plus the swallowed Venue Occupancy scrapes. `logScrapeFailure` logs the error message and its `cause`: `warn` when transient, `error` with the stack otherwise.

Constraints:

- The scraper runs on Node (undici) and on workerd. Both ship `AbortSignal.timeout`; how each one rejects an aborted `fetch` is not guaranteed to be the same.
- Tests run offline; `vi.useFakeTimers` does not move `AbortSignal.timeout`, which uses the runtime's own timer.
- On the Worker, config values come from bindings declared in `cloudflare.config.ts`, not from the shell environment.

## Goals / Non-Goals

**Goals:**

- One limit, enforced in `fetchHtml`, so every current and future scraper function is bounded.
- A timeout is recognisable by type, on both runtimes, without reading error names or messages.
- No change at the catch sites.

**Non-Goals:**

- No change to `logScrapeFailure`, `classifyError` or any view.
- No binding for the limit in `cloudflare.config.ts`: staging and production use the default.

## Decisions

### `AbortSignal.timeout` on the fetch, body read included

`fetchHtml` creates `AbortSignal.timeout(limitMs)`, passes it as `signal`, and reads `res.text()` while the same signal is live. The signal aborts the body stream too, so a host that sends headers and then stalls is also cut off. Alternative: `Promise.race` against a timer. Rejected: the request keeps running after the race is lost.

As built: the signal, the `fetch` and the body read later moved to `fetchText` (`src/lib/http-client.ts`, commit `59afcb3`). `fetchHtml` passes the limit in as `timeoutMs`.

### Detect the timeout by `signal.aborted`, not by the error

The `fetch` and the `res.text()` sit in one `try`. In the `catch`, `signal.aborted` decides: aborted means the limit was hit, and `fetchHtml` throws the typed error below with the caught error as `cause`; otherwise the error is rethrown untouched (a `TypeError` transport failure keeps its class). The non-ok check stays outside the `try`, so a `ClickTTError` for a 503 is not caught. Alternative: test for a `DOMException` named `TimeoutError`. Rejected: it compares a string and depends on what each runtime rejects with.

As built: `fetchText` does this check and throws the neutral `HttpTimeoutError`; `fetchHtml` rethrows it as the typed error below, with the original abort error as `cause`. A non-ok status is reported without reading its body.

### Typed error: `ClickTTTimeoutError extends ClickTTError`

New class in `src/lib/errors.ts` with the readonly fields `url` and `limitMs` and the message `click-tt.ch did not answer within <limitMs> ms on url <url>` (same shape as the existing "returned 503 … on url" message; `CODING_STANDARDS.md`: one error type per failure category, the message names target and values). Subclassing `ClickTTError` keeps a safe fallback: should a timeout ever reach `onError`, `classifyError` already renders a localized 400 for any `ClickTTError`. Alternative: rethrow as `TypeError` so the classifier needs no change. Rejected: it hides the category behind a built-in class.

Prefactoring: `AppError` and `ClickTTError` take an optional `ErrorOptions` and forward it to `Error`, so the new class is thrown as `new ClickTTTimeoutError(url, limitMs, { cause: err })` and `preserve-caught-error` is met.

### Classifier: timeout first

`transientScrapeErrorKey` checks `ClickTTTimeoutError` before `ClickTTError` and returns `scrape_error_unreachable`. A test pins the order, because swapping the two checks would silently change the message to "click-tt.ch is currently reporting an error". The `TypeError` branch stays.

### Logging needs no new code

`logScrapeFailure` already logs `error.message` and `cause`. For a timeout the line reads: `error: "click-tt.ch did not answer within 10000 ms on url https://www.click-tt.ch/…"`, `cause: "TimeoutError: …"`, at `warn`, next to the operation's inputs. Alternative: separate `url` and `limitMs` log fields. Rejected: `Scrape step` already logs a `url` field with a different meaning (the wizard URL), and no other scrape failure has such fields.

### Config key `click-tt-fetch-timeout-ms`

Convict key in `src/config.ts`: env `APP_CLICK_TT_FETCH_TIMEOUT_MS`, default `10000`, validated as a positive integer with a custom format function (as `fixed-now` does). Convict's built-in `nat` would accept `0`, and `AbortSignal.timeout(0)` fails every scrape. `fetchHtml` reads the value per call, as it reads `click-tt-fixtures-dir`, so a test can change it with `config.set`. `.env-template` gets a commented entry. Default chosen by the user (grill Q1): no latency measurement of click-tt.ch exists; a limit that is too low turns a slow but healthy site into false Scrape Failures, one that is too high only costs waiting time.

### Test seams

- **Scraper**, `src/lib/click-tt-scraper.spec.ts` (`describe('fetchHtml')`), existing seams `vi.stubGlobal('fetch')` and `config.set`: the limit is set to 10 ms, real timers. The stub honours `init.signal` (it rejects with `signal.reason` on `abort`), once for a `fetch` that never settles and once for a response whose `text()` never settles. Both reject with `ClickTTTimeoutError` carrying the URL and the limit. A rejected `fetch` without an abort still surfaces as the same `TypeError`. In Fixture Mode with a 1 ms limit the scrape resolves and `fetch` is not called.
- **Classifier and log line**, `src/lib/scrape-errors.spec.ts`: the timeout maps to `scrape_error_unreachable`; `logScrapeFailure` warns with message and cause.
- **Wizard**, `src/routes/create/scrape/scrape-wizard.spec.ts` (`describe('transient scrape failures')`), the highest seam: a hanging `fetch` with a short limit renders the unreachable message, the alert and the retry link with status 400.
- **Config**, `src/config.spec.ts` (`freshConfig`): default, an env string becomes a number, `0`, a negative value and a non-number are refused.
- No new e2e: the e2e server runs in Fixture Mode, which never fetches. The inline alert with its retry control is already covered by `e2e-tests/error-handling.e2e.ts` through the `E2E_ERROR` marker. Alternative: a second marker that fakes a timeout. Rejected: it would test the marker, not the signal.
- `src/lib/clash-check.ts` has no spec of its own and its catch sites do not change; the classifier test covers the new branch they rely on.

### Worker confirmation

`npm run worker:smoke` builds and boots the Worker but never calls the scraper, so it only proves that the bundle still loads. The signal itself is confirmed once by hand (grill Q3): add `APP_CLICK_TT_FETCH_TIMEOUT_MS: bindings.text('1')` to the `env` block of `cloudflare.config.ts` (uncommitted), run `npm run db:dev` and `npm run worker:dev`, open the wizard's leagues step, and expect the "click-tt.ch could not be reached" alert with the retry control. Then remove the binding. A shell variable alone would not reach the Worker. This run starts one live request to click-tt.ch, aborted after 1 ms.

### UI text

The change adds and changes no user-facing text. It reuses one existing key:

| Key | de | en | Page and state |
|---|---|---|---|
| `scrape_error_unreachable` (unchanged) | click-tt.ch konnte nicht erreicht werden. Versuch es später noch einmal. | click-tt.ch could not be reached. Try again later. | Scrape wizard step, inline alert after a Scrape Failure; now also after a timeout |

### No ADR

A timeout on an external call is a documented standard (`CODING_STANDARDS.md`), easy to reverse, and unsurprising. The default value is a tunable, not an architecture decision. Fails the ADR bar.

## Risks / Trade-offs

- [10 s is a guess; a slow but healthy click-tt.ch page (a club's whole-season schedule) could run into it] → the `warn` line names URL and limit, so false timeouts show up in the Worker log; raise the default, or add a binding in `cloudflare.config.ts`.
- [Worst-case wait is twice the limit on the two chained paths] → accepted (proposal.md, Non-goals).
- [workerd may reject an aborted `fetch` differently from undici] → the code does not look at the rejection, only at `signal.aborted`; the manual Worker run confirms it.
- [The Worker may not hand an `APP_*` text binding to convict as expected] → the manual run would then show the leagues instead of the alert; this only affects the check and later tuning, not the default.
- [A transport failure in the same instant as the abort is reported as a timeout] → both are transient and show the same message.
- [The temporary binding gets committed] → the task ends with `git status` showing `cloudflare.config.ts` unchanged.
