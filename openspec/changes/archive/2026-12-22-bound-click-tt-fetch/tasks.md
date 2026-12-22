# Tasks

## 1. click-tt.ch requests give up at the time limit

Blocked by: none

- [x] 1.1 Prefactor `src/lib/errors.ts`: `AppError` and `ClickTTError` take an optional `ErrorOptions` and forward it to `Error`; no behavior change. — verify: `npx vitest run src/lib/errors.spec.ts src/build-app.spec.ts` is green (add an `errors.spec.ts` case that a passed `cause` is kept); `npx eslint src/lib/errors.ts`
- [x] 1.2 Add the convict key `click-tt-fetch-timeout-ms` (`APP_CLICK_TT_FETCH_TIMEOUT_MS`, default `10000`, positive integer via a custom format) to `src/config.ts` and a commented entry to `.env-template`. Tests first in `src/config.spec.ts` with `freshConfig`: the default is `10000`; env `'2500'` yields the number `2500`; `'0'`, `'-1'` and `'abc'` are refused. — verify: `npx vitest run src/config.spec.ts` is green
- [x] 1.3 Add `ClickTTTimeoutError extends ClickTTError` (`url`, `limitMs`, message as in design.md) to `src/lib/errors.ts`, and bound `fetchHtml` in `src/lib/click-tt-scraper.ts` as in design.md ("`AbortSignal.timeout` on the fetch", "Detect the timeout by `signal.aborted`"). Tests first in `src/lib/click-tt-scraper.spec.ts` (`describe('fetchHtml')`), limit set to 10 ms with `config.set` and reset afterwards: a `fetch` that never settles rejects with `ClickTTTimeoutError` whose message holds the URL and `10 ms`; a response whose `text()` never settles does the same; a `fetch` rejected with `TypeError` surfaces as that `TypeError`; in Fixture Mode with a 1 ms limit `fetchLeagues` resolves and `fetch` is not called. — verify: `npx vitest run src/lib/click-tt-scraper.spec.ts src/lib/errors.spec.ts` is green
- [x] 1.4 `transientScrapeErrorKey` (`src/lib/scrape-errors.ts`) returns `scrape_error_unreachable` for `ClickTTTimeoutError`, checked before `ClickTTError`; update its doc comment. Tests first in `src/lib/scrape-errors.spec.ts`: the timeout maps to `scrape_error_unreachable` (not `scrape_error_click_tt`); `logScrapeFailure` logs it through `logger.warn` with the message (URL and limit) and the cause, not through `logger.error`. — verify: `npx vitest run src/lib/scrape-errors.spec.ts` is green
- [x] 1.5 Wizard test in `src/routes/create/scrape/scrape-wizard.spec.ts` (`describe('transient scrape failures')`): with a hanging `fetch` stub that honours `init.signal` and a 10 ms limit, the leagues step answers 400 with `role="alert"`, "click-tt.ch could not be reached." and the retry link to the current URL. — verify: `npx vitest run src/routes/create/scrape` is green
- [x] 1.6 arc42, per the `app-arc42-docs` skill: §3 (`03-context-and-scope.md`, click-tt URL surface: each request has a time limit), §7.3 (`07-deployment-view.md`, config table: the new key, env var and default), §8 (`08-concepts.md`: `ClickTTTimeoutError` in the error hierarchy and in the transient scrape failures paragraph). — verify: `grep -rn "click-tt-fetch-timeout-ms" docs/arc42/` finds §7.3; `npx prettier --check docs/arc42`
- [x] 1.7 Narrow gate for the group: lint and unit tests, coverage ≥ 95 % on every metric. Do not run the e2e in a subagent: the run happens once in 2.4. — verify: `npm run lint` and `npm run test` exit 0

## 2. Integration

Blocked by: 1

- [x] 2.1 Worker bundle still boots with the change. — verify: `npm run worker:smoke` exits 0
- [x] 2.2 Confirm the signal on workerd by hand, as in design.md ("Worker confirmation"): temporary binding `APP_CLICK_TT_FETCH_TIMEOUT_MS: bindings.text('1')` in `cloudflare.config.ts`, `setsid npm run db:dev &` and `setsid npm run worker:dev &`, open the wizard's leagues step, then stop both process groups (`kill -- -<PID>`) and remove the binding. — verify: the step shows the "click-tt.ch could not be reached" alert with the retry control and the Worker log has one `warn` line naming the URL and `1 ms`; afterwards `git status --short cloudflare.config.ts` prints nothing and `ss -ltn` shows neither port listening
- [x] 2.3 Delete the legacy issue `.scratch/scrape-timeout/` (replaced by this change). — verify: `ls .scratch/scrape-timeout` fails
- [x] 2.4 Full gate, once. — verify: `npm run verify` exits 0

## Workflow follow-up

- Archive the change with `openspec-archive-change` once it is merged to `main`.
