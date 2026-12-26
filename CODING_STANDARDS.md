# Coding standards

Judgement calls a reviewer checks in the diff. Rules a linter, `tsc` or a test can enforce belong there instead (`npm run lint`).

Goal: code that is easy to understand and cheap to change. Each rule below is a tool against complexity, not a law: over-applying one (functions split too small, premature DRY, interfaces with one implementation) adds complexity instead. Simplicity and YAGNI: the `ponytail` skill.

## Errors and logging

- **A swallowed error logs its cause.** A `catch` that turns an error into a UI message, a fallback value or a state flag logs the original message through `logger` (`src/lib/logger.ts`): `warn` for an expected failure, `error` for a likely bug. The log line carries enough to likely reproduce the failure: the error message and its `cause` (stack for `error`), the operation and its inputs (URL or route, ids such as the session id, the relevant parameters and state, e.g. team, status, dates). Never log secrets: organizer password, invitation token, session cookies. In production the Worker log is the only place the cause survives (arc42 §8.8). Example: `logScrapeFailure` (`src/lib/scrape-errors.ts`) at the catches in `src/lib/schedule-check.ts`. Exempt: parse helpers that return a fallback for malformed input (`temporal-utils.ts`, `queryParam`); there the failure is the answer.
- **An error message names the root cause on its own.** On-call reads one log line plus a stack trace, with no debugger and no repro. The message carries the failed operation, the reason and the values: entity and id, offending value against the expected one, current state. `Postponement abc123: cannot add a Proposed Date in status Confirmed`, not `Invalid state`. Batches name the index or key of the failing element; external calls name the target (click-tt.ch URL), status code and a truncated body. Ids over content; no secrets.
- **A translating layer adds its own context.** A rethrow says what this layer tried, with which input, and passes the original as `cause` (`preserve-caught-error` enforces the `cause` inside a `catch`). It does not repeat the cause's message.
- **One error type per failure category.** Throw the `AppError` subclass (`src/lib/errors.ts`) that maps to the right HTTP status; add a subclass for a new category rather than a bare `Error` or an overloaded message.
- **A `catch` handles or rethrows, at one layer.** A catch-all belongs only in the boundary handler (`onError` in `src/build-app.tsx`). `?.`, `?? fallback` and empty catches stay on values that are legitimately optional; a fallback that hides a bug is a defect.

## Seams for system resources

- **Logic reaches system resources only through a seam.** Clock (`new Date()`, `Temporal.Now`), randomness, ids, env vars, network and storage come in through a small domain-shaped port, never a 1:1 mirror of the platform API: the request clock `app.clock()` (an `AppClock`, `src/lib/clock.ts`; in production `serverClock` over `nowInstant()` in `src/lib/temporal-utils.ts`, the only reader of the clock, pinned by `APP_FIXED_NOW`; the e2e server may swap in a fixed clock per request, ADR-0034), `PostponementRules.newId()` (`src/lib/postponement.ts`, over `crypto-utils.ts`), `SessionStore`, click-tt as `app.clickTT` (a `ClickTT`, `src/lib/click-tt-scraper.ts`; the scraper exports no free scraping function, and a spec passes `fakeClickTT()`; its calls keep the scraper's old signatures on purpose, ADR-0036), `fetchText` (`src/lib/http-client.ts`) for outbound HTTP, the `now` option of `ical.ts`. Where a value suffices, pass it in (`today` or `now` as a parameter, read once from `app.clock()` in the handler). Lint bans `Date.now`, `new Date()`, `Date()`, `Temporal.Now`, `Math.random` (each bare or via a receiver such as `globalThis`), `randomUUID`/`getRandomValues` on any receiver, importing them or `webcrypto` from `crypto`/`node:crypto`, and the global `fetch` (bare or on `globalThis`, `global`, `window`, `self`) in production code; only `temporal-utils.ts` may read the clock, only `crypto-utils.ts` randomness and only `http-client.ts` the network; the forms lint cannot catch (an aliased `Date`, say) are the reviewer's job.
- **A `vi.spyOn` on a global or a `vi.mock` of a platform module signals a missing seam.** Add the seam, then inject a fake in the test.

## Immutable data, pure functions

- **Immutable by default.** Model fields and collections are `readonly` (`readonly Player[]`, `Readonly<T>`, `as const`). A change produces a new value (spread, `map`, `filter`, a `with…` helper); parameters and shared state are never mutated in place.
- **Calculations are pure.** A calculation's result depends only on its arguments: `now`, ids and config come in as values. Side effects (store, scrape, log) sit in the handler around it: functional core, imperative shell. Example: `PostponementRules` returns new `Postponement` values; the route handler saves them.
- **Mutation stays local.** A mutable accumulator inside one function is fine when it never escapes; so is a measured hot path behind a pure API.
- **Signals:** a `void` function that mutates its argument; mutable module-level state; a calculation that needs mocks to be tested.

## Flat control flow

Lint caps nesting at depth 3, callbacks at 3 levels in production code (specs and e2e tests exempt), and forbids `else` after `return`. The reviewer checks what lint cannot see:

- **Guard clauses come first.** Preconditions, missing values and error cases `return` or `throw` at the top; the happy path runs unindented below them. Invert the condition instead of wrapping the body.
- **Loops filter, then act.** A `continue` guard or a `filter`/`map` chain replaces an `if` nested in the loop body.
- **Async code is `await`ed in sequence,** not nested in `.then()` callbacks.
- **Cleanup survives early exits.** It lives in `finally`, not at the end of the function.
- **Signals:** returns scattered through a long body (extract a function; guards belong at the top); a `result` variable assigned in several branches and returned at the end.

## Trust boundaries

- **Parse at the edge, trust inside.** Route handlers are the trust boundary: form bodies, params, query strings, cookies, click-tt.ch HTML and env vars are untrusted. Parse them into domain types with a Valibot schema (`mapValidationToErrors()` for the UI) before any logic or store access; reject instead of repairing or guessing. Client-side validation is UX only and mirrors a server rule.
- **Invariants live in the factory.** A domain value is created valid (`PostponementRules.create`), so no invalid instance exists downstream. Code inside the boundary trusts its types and does not re-check them; an impossible state throws `InternalError`.
- **Anti-corruption at the adapter.** External models (click-tt.ch markup, Turso rows) are mapped at the scraper or store and stay out of the domain.
- **External calls are bounded.** Every fetch has a timeout and validates the response; retries are bounded and only for idempotent requests; sizes (pages, loops, payloads) have a cap.
- **Fail closed.** A missing or wrong token denies access (ADR-0002).
- **A test-only switch is fenced.** A config key that weakens production behaviour for tests (the test clock, a cheap password hash) defaults to the production value, and the server refuses to start with the weaker value unless `use-fixtures` is on (`src/config.ts`).
- **Signals of over-defence:** a null check on every line, `try`/`catch` "just in case", the same validation in every layer.

## Testing

How to write tests: the `app-testing` skill. The reviewer checks:

- **Tests run offline.** No test of any kind (unit, browser, e2e) fetches an external resource: click-tt.ch pages come from the fixtures in `src/lib/__fixtures__` or a stub that serves one, everything else from the app on loopback. The guards (Vitest setup file `src/lib/__test-utils__/no-network.ts`, Playwright's `context` fixture in `e2e-tests/fixtures.ts`) fail a test that tries; a test that trips one gets a fixture or stub, and the guard stays as it is.

## Change-proof types

A change to a type breaks the build at every place that must react: a forgotten spot is a compile error, not a runtime surprise. `tsc` strict mode and `switch-exhaustiveness-check` enforce the mechanics; the reviewer checks the escape hatches that silence them.

- **Closed sets are unions.** Statuses, teams, roles, events and locales are string-literal unions or `as const` objects (`AppLocale`), never free `string`. Variants with different data are a discriminated union.
- **Per-value tables are keyed by the type.** A lookup over a union uses `satisfies Record<Status, …>`, so a new member is a compile error. A `default` branch or a trailing `else` handles "the rest" only for an open type.
- **Construction lists every field.** Object literals carry their declared type or `satisfies T`. Required data is never optional (`?`), `Partial<T>` or cast (`as T`, `{} as T`). An optional field means absent, not `undefined` (`exactOptionalPropertyTypes`); widen to `T | undefined` only where `undefined` is a real value.
- **No `as` casts.** Lint bans type assertions (except `as const`) outside specs and e2e tests. Parse at the boundary, narrow with a type guard, or use `satisfies`. Where the compiler truly cannot know, an `eslint-disable-next-line` carries the reason; the reviewer checks the reason on every `eslint-disable`.
- **Access by symbol, never by string.** No `obj['field']` or string paths that mirror field names. Translation keys go through `TranslationKeys`.
- **Domain types over primitives** where two values could swap: two string ids in one signature, a boolean flag parameter.
- **Expected failures the caller must handle** come back as a discriminated result type, since `catch (e: unknown)` is untyped.
- **Where the compiler cannot reach** (stored JSON, templates, locale files), a guard test iterates the type and asserts each member has its mapping (`builders.spec.ts`, `translations.spec.ts`).

## Design

- **Behaviour lives with its data.** A function that reads more of another module's data than its own belongs in that module: move it there (Tell, Don't Ask). `canChangeDatesAndPlayers(status)` lives in `postponement.ts`, not as a status check repeated in each route. Not feature envy: DTO mapping at the edge, deliberately separate policy objects.
- **One reason to change per module.** Changing the scraper does not require understanding vote tallying.
- **Depend on a module's public surface only.** Import what a module exports for others, never its internals. Expose only what callers need.
- **DRY applies to knowledge, not look-alike code.** Deduplicate when two pieces change for the same reason; similar-looking code in two features stays duplicated. Extract a shared helper once two real callers exist.
- **Comments explain why:** the business decision, the constraint, the workaround. A comment that restates the code goes.
- **Consistency wins.** The project's existing pattern beats personal preference.

## Architecture

- **Package by feature.** A route feature is a vertical slice under `src/routes/<feature>/` (handlers, views, feature-only helpers together). Code moves to `src/lib/` only when it is domain logic (`postponement.ts`, `models.ts`) or shared by at least two features. Route code that two features share and that needs `App` lives in a shared route folder instead (`src/routes/partials/`, `layouts/`, `captain/`), since the lib imports no route code. No horizontal `services/` or `helpers/` folders.
- **Deep modules, small surfaces.** A module hides a lot behind a small interface. A pass-through wrapper whose interface is as wide as its body is the anti-pattern; a growing export list signals a module getting shallow. Vocabulary: the `codebase-design` skill.
- **Dependencies point inward.** `src/lib/` imports no route code; the domain (`postponement.ts`) imports no Hono, store or scraper code. Ports (`SessionStore`) are defined by the domain and implemented by infrastructure.
- **One error contract per boundary.** Domain errors map to HTTP once, in `onError`; handlers throw, they do not render error pages themselves.
- **Explicit calls over events.** Modules call each other directly; indirection waits for a present need.
