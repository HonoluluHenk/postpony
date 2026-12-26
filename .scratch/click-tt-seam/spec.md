# click-tt-seam: click-tt behind a port on `App`

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-26 (ADR-0036). Every number under *Measured facts* was measured that day on `main` and will drift: the work waits for htmx 4 and for the split of the handler specs, which both edit the specs named here.

## Problem Statement

Handlers and domain modules call click-tt through free functions of the scraper module. There is no place to hand a test another click-tt, so tests reach it in four different ways, and Fixture Mode is a branch inside the production page fetch.

- Three specs replace the scraper module with `vi.mock`: the edit bundle, the opponent bundle and the match creation handler's spec. `CODING_STANDARDS.md` (*Seams for system resources*) reads such a mock as a missing seam. After the split of the handler specs the mock is repeated in every spec that reaches click-tt, because the test runner hoists it per file.
- Two specs stub the global `fetch` to serve click-tt pages: the match-finding wizard's spec and the scraper's spec. The wizard's spec carries its own copy of the scraper's mapping from URL to fixture file.
- Three specs switch Fixture Mode on at run time by writing to the config, and off again after each test.
- The Schedule Check already takes its click-tt as an argument, but the handlers cannot pass one: they use a module default. That default is the only reason the edit and opponent specs mock the scraper module.
- Fixture Mode lives in the production page fetch: a config read on every fetch, a non-literal dynamic import of the file system that exists only to keep it out of the Worker bundle (with two lint suppressions), and the e2e error marker that forces a Scrape Failure. The Worker never runs Fixture Mode, yet it ships this branch and the marker.

## Solution

Handlers reach click-tt through a port that `App` hands out, like the session store and the request clock. The server wires the real click-tt once at start-up. A spec passes a fake to the mock `App` and gives it the answers the case needs; no spec replaces the scraper module.

Fixture Mode becomes a second source of pages, chosen where the Node server is wired. The production page fetch has no fixture branch, the scraper reads no config, and the Worker bundle holds neither the fixture code nor the e2e error marker.

The work runs in three tickets. Ticket 01 puts today's scraper functions behind the port and removes the scraper mocks. Ticket 02 puts a page source under the port and moves Fixture Mode to start-up. Ticket 03 moves the specs that stub the global `fetch` to the page source. Nothing a user sees changes.

## User Stories

1. As an implementer of a handler, I want click-tt from `App`, like the store and the clock, so that I do not import the scraper.
2. As an implementer of a handler spec, I want to pass a fake click-tt to the mock `App`, so that I mock no module.
3. As a reader of a spec, I want its click-tt answers in the set-up of the case, so that I see what the case depends on.
4. As an implementer, I want a spec that passes no fake to get one that refuses every call, so that a handler that reaches click-tt by accident does not get a silent default.
5. As an implementer, I want the call assertions of today (`toHaveBeenCalledWith`, `not.toHaveBeenCalled`) to keep working on the fake, so that a test body changes by a rename only.
6. As an implementer of the split specs, I want the repeated scraper mock and its reset gone from every spec, so that the shared set-up of a folder can hold the fake.
7. As a reviewer, I want the scraper module to export no free scraping function, so that a handler cannot go around the port.
8. As the maintainer, I want the Schedule Check to keep deciding what it fetches, so that the handlers hold no fetch logic.
9. As a reader of the Schedule Check, I want it to see only the two calls it needs, so that its fake stays two functions.
10. As an implementer of the Schedule Check's handlers, I want to pass the click-tt of `App` to the check, so that the check has no module default.
11. As the maintainer, I want the same tests before and after ticket 01, by name and by number, so that I know the seam changed set-up and nothing else.
12. As a reader of the production page fetch, I want no fixture branch in it, so that I read one path.
13. As the maintainer, I want the Worker bundle free of the fixture code and of the e2e error marker, so that production ships no test switch.
14. As the maintainer, I want CI to prove that on every deploy, so that the fence cannot rot.
15. As an implementer, I want lint to refuse an import of the fixture source outside the Node entry and specs, so that the Worker cannot pick it up by accident.
16. As a developer, I want `npm run dev` to serve the fixtures and `npm run dev:live` to scrape click-tt.ch as today, so that my workflow does not change.
17. As an e2e author, I want the error marker to work as today, so that the Scrape Failure test needs no change.
18. As an implementer of a parser case, I want to hand the scraper one page as a string, so that I stub no global.
19. As a reader of the scraper spec, I want parser cases, HTTP failure cases and fixture cases in three specs, each beside its module, so that each spec tests one thing.
20. As an implementer of a spec that runs through the built app, I want to pass the fixture source to it, so that I write no config at run time.
21. As a reader of the match-finding wizard's spec, I want it to use the one mapping from URL to fixture file, so that a new fixture is named in one place.
22. As the maintainer, I want a stub of the global `fetch` only in the specs of the two modules that wrap it, so that the network seam is tested at the seam.
23. As a reader of the scraper, I want it to import no config, so that its inputs are its arguments.
24. As an operator, I want a Scrape Failure to look the same to the Organizer and in the log as today, so that nothing changes in support.
25. As the maintainer, I want each ticket to pass `npm run verify:fast` and to ship alone, so that one can be on `main` while the next waits.
26. As a future reader, I want an ADR that says why there is one port, why Fixture Mode is chosen at start-up and why the marker stayed, so that I do not undo it.
27. As an agent who writes a test, I want the testing skill to show the fake and the fixture source, so that I do not copy a removed pattern.
28. As a reader of the architecture docs, I want them to name the port and the page sources, so that they match the code.

## Implementation Decisions

### The port (ticket 01)

- One port, type `ClickTT`, with the eight calls of today: leagues, groups, teams, matches, players, club id, venues, club meetings. Names and signatures stay as they are. This is a move, not a redesign.
- `App` hands it out as the field `app.clickTT`. There is one instance per app, like the session store, not one per request like the clock. The built app passes it to every `App`, the error page's included.
- The scraper module exports the port, the types of what it returns, and its two pure helpers (the season window, the club id of a page). It exports no free scraping function.
- In ticket 01 the real port is the set of today's functions, unchanged inside. The fixture branch stays in the page fetch until ticket 02.
- The six production callers switch to `app.clickTT`: the four GET steps of the match-finding wizard, the match creation handler, and the Schedule Check through its call sites. The six modules that import only types from the scraper are not touched.

### The Schedule Check

- The Schedule Check keeps its own narrow port of two calls (a team's schedule, a club's home Matches in one season). It still takes a port, not fetched schedules: which sources a reason fetches, "no second request after a failed team fetch", the logging of a failure and reading the clock after the fetches stay in the check.
- Its source becomes a required argument. The module default is deleted; what it was becomes a small adapter from `ClickTT` to the check's port. The three call sites in the handlers apply the adapter to `app.clickTT`.

### The fake (ticket 01)

- One fake in the shared test helpers: an object of the eight calls, each a `vi.fn()`, typed as the mocked `ClickTT`. A spec gives a call its answer with the usual mock methods and asserts on it as today.
- A call without an answer rejects with an error that names the call ("unexpected click-tt call"). The mock `App` uses such a fake when a spec passes none.
- The match creation handler's spec loses the silent defaults of its mock. It gets a spec-local helper that answers "click-tt has nothing": no players, no club id, no venues.
- Known hole, accepted: a Schedule Check catches every error and reports the check as failed, so an unexpected call there does not turn a test red. It behaves as today, where a reset mock ends in the same catch. The existing `not.toHaveBeenCalled()` assertions stay. No after-test check is added to the helper. (The maintainer did not answer this question in the grill; this is the recommended answer.)

### The page source (ticket 02)

- A page source has one operation: a URL in, the page's HTML out as a string. The port parses it. The HTML parser does not appear in the source's interface.
- A page source throws the domain errors itself. The HTTP source wraps the HTTP client and turns a refused status and an exceeded time limit into the two click-tt errors of today. Any other error passes through unchanged, as today.
- The fixture source reads the page from a file. It holds the mapping from URL to fixture file and the e2e error marker, both unchanged: the marker anywhere in the URL throws the click-tt error that the UI shows as a Scrape Failure. A URL without a fixture file still throws a plain error.
- The fixture source is a Node-only module with a static import of the file system. The non-literal dynamic import and its two lint suppressions are deleted.
- The real port is built over a page source. Fixture Mode is the same port over the fixture source, not a second set of eight calls.
- The page sources take their settings as arguments: the time limit for the HTTP source, the directory for the fixture source. The scraper module imports no config. The time limit is read once where the app is wired, not on every request.

### Where the page source is chosen (ticket 02)

- In the entry files, like the e2e test clock (ADR-0034). The Node entry passes the fixture source to the built app when the fixtures directory is configured. The Worker entry passes nothing. Without one, the built app uses the HTTP source with the configured time limit.
- Two fences keep the fixture source out of the Worker: lint refuses an import of the fixture source's module anywhere but the Node entry and specs; `npm run worker:smoke` fails when the Worker bundle contains the marker string `E2E_ERROR`. After ticket 02 the marker lives only in the fixture source, so its absence proves the module is not bundled.

### Names

- Type `ClickTT` and field `app.clickTT`, in the spelling of `ClickTTError`. The identifiers that spell it `ClickTt` (the click-tt Team Identity type, the Schedule Check's adapter) keep their spelling.
- "Page source" is an implementation word. It gets no glossary entry.

### Order and tickets

- htmx 4 first, then the split of the handler specs (its tickets 01 to 03), then this.
- Ticket 01: click-tt behind a port on `App`. Blocked by the three split tickets.
- Ticket 02: Fixture Mode is a page source chosen at start-up. Blocked by 01. It changes production code and its guards. Specs change only where they must: the specs through the built app pass the fixture source, and the scraper's and the wizard's spec build their port over a page source in their set-up. The stubs of the global `fetch` keep working, because they sit under the HTTP source.
- Ticket 03: specs reach click-tt through the page source. Blocked by 02. Tests only: the scraper's spec is split three ways, the wizard's spec uses the fixture source, and the global `fetch` is stubbed in two specs only.
- Tickets 02 and 03 touch no spec of the edit, join or opponent folders.
- One commit per ticket. Each ticket ships alone.

### Docs

- ADR-0036 records the decision for all three tickets and is written with this spec.
- With ticket 01: the seam list in `CODING_STANDARDS.md`, the building-block and concepts sections of arc42, and the testing skill (how a handler spec answers click-tt).
- With ticket 02: the Fixture Mode entry of `GLOSSARY.md` (reworded, not renamed), the arc42 sections that describe Fixture Mode (introduction, context, solution strategy, building blocks, deployment, quality, glossary pointer), and the *Offline tests* part of the testing skill where it tells a spec to write the fixtures directory to the config.
- With ticket 03: the *Offline tests* part of the testing skill where it tells a spec to stub the global `fetch`.

### Rejected

- **Seam before the split of the handler specs:** the split would then move no scraper mock, but the seam would edit two bundles that htmx 4 is changing, and three tickets that are ready would be reopened.
- **Two ports, one for the wizard and one for the Schedule Check:** the matches call serves both. The check keeps a narrow view instead.
- **Fetched schedules passed to the Schedule Check as values:** moves the check's fetch logic into three handlers.
- **Reshaped signatures** (a team identity in place of three strings): rewrites the wizard, the scraper spec and every call assertion for no gain.
- **A hand-written fake with an answer table and a call log:** needs a typed call log to keep the argument assertions that the `vi.fn()` members give for free.
- **A lint rule against importing the scraping functions:** not needed once they are no longer exported.
- **A request-scoped switch for the Scrape Failure** (a cookie, like the test clock): needs a page source per request, for one e2e test.
- **A second click-tt implementation for Fixture Mode:** eight more methods; the page source is one.
- **One ticket for everything:** the port and the page source ship alone; any other cut between them leaves both paths alive or breaks the mocks half-way.
- **One ticket for the page source and the spec rewrite:** the production change with its guards and the rewrite of the scraper's and the wizard's spec do not fit one context together. The old stubs keep working after ticket 02, so the rewrite is its own ticket.
- **Ticket 01 as three tickets** (add the port beside the free functions, move the callers in two batches, remove the free functions): it would land green, but the change is six callers and about thirty mock lines, and three tickets mean three gate runs.

## Measured facts

Measured on `main` on 2026-12-26. An implementer measures again at the start of the ticket and does not rely on these numbers.

- The scraper module exports eight scraping functions. Six production modules call them: `leagues-get`, `groups-get`, `teams-get`, `matches-get`, `match-post` (the match creation handler) and `schedule-check`. Six more import only types: `clashes`, `venue-occupancy` and four view components of the wizard.
- The Schedule Check's port is `ScheduleSource` in `schedule-check.ts`; its default is `clickTtSchedules`. The check is called without a source at three sites: `recheck-schedule.ts` (once) and `proposed-dates-post.ts` (twice).
- Scraper mocks:

| Spec                         | Lines | Lines that use the mock | Mocked calls                          |
|------------------------------|-------|-------------------------|---------------------------------------|
| `edit-handlers.spec.ts`      | 3295  | 16                      | matches, club meetings                |
| `opponent-handlers.spec.ts`  | 825   | 9                       | matches, club meetings                |
| `match-post.spec.ts`         | 470   | 7                       | players, club id, venues (all three)  |

- Stubs of the global `fetch` that serve click-tt pages: `scrape-wizard.spec.ts` (with its own `fixtureForUrl`) and `click-tt-scraper.spec.ts` (1024 lines; 15 uses of its `stubHtml` helper, 6 more direct stubs).
- Fixture Mode switched on at run time through the config: `build-app.spec.ts`, `one-write-batch-per-request.spec.ts`, and the fixture block of `click-tt-scraper.spec.ts`.
- The e2e error marker has two users: one test in `e2e-tests/error-handling.e2e.ts` (it writes the literal `E2E_ERROR` into the championship parameter) and one unit test of the scraper.
- The guard of the test clock, to copy: the `no-restricted-imports` pattern for `test-clock` in `eslint.config.js`, and the bundle check for the cookie name in `scripts/worker-local.sh`.
- `src/index.ts` is excluded from coverage, so the choice of the page source there needs no unit test.

## Testing Decisions

A good test here checks what a handler answers for a given click-tt answer, or what the scraper returns for a given page. It does not check which module was called.

- **Seam for handlers:** the port on `App`. Handler specs keep calling the handler function with the mock `App` from the shared test helpers, on an in-memory store, and pass the fake. Prior art: the fixed clock passed to the mock `App`, and the in-memory session store.
- **Seam for the scraper:** the page source. Parser cases hand the port an inline source that returns one page. Prior art: the fake schedule source in the Schedule Check's spec.
- **Seam for the network:** unchanged, the HTTP client. A stub of the global `fetch` remains in two specs only: the HTTP client's and the HTTP page source's. The status and time-limit cases of the scraper spec move to the HTTP page source's spec.
- **Fixture source:** its own spec holds the fixture cases of the scraper spec and the marker case.
- **Specs through the built app and the wizard's spec** use the real port over the fixture source; a case that needs an odd page hands in an inline source. No spec writes the fixtures directory to the config at run time.
- **Proof for ticket 01:** the sorted list of full test names of the unit project is the same before and after, and so is the number of tests. Test bodies differ only where a mock was named. No spec contains a `vi.mock` of the scraper module, and no module outside the scraper imports a scraping function from it.
- **Proof for ticket 02:** the sorted list of full test names of the unit project is the same before and after, and so is the number of tests. A test body changes only where it wrote the fixtures directory or the time limit to the config. The scraper module imports no config and contains no dynamic import. `npm run worker:smoke` shows the new check.
- **Proof for ticket 03:** every test keeps its name; the cases that leave the scraper spec are found, by name, in the specs of the two page sources, and the total number of tests is the same. The global `fetch` is stubbed in two specs. No production module changes.
- **Gates:** narrow to wide. The changed specs and lint on the changed files first, then the folder, then `npm run verify:fast`, which each ticket must pass. Coverage stays at or above 95% for all metrics in every file; the fake in the test helpers and the two page sources are measured like any module. The e2e suite is not changed; its Scrape Failure test proves the marker in the final `npm run verify` on the integration branch.

## Out of Scope

- Anything a user sees. No page, text or URL changes.
- The parsers and the click-tt URL surface.
- New signatures or names for the eight calls.
- The two config keys for Fixture Mode (the flag and the directory) and the rule that links them.
- A rename of the identifiers that spell `ClickTt`.
- An after-test check for unanswered calls in the shared test helper.
- The e2e suite and the fixtures themselves.
- A clearer way than the marker to force a Scrape Failure.

## Further Notes

- The split of the handler specs decides which specs carry a scraper mock when ticket 01 starts. The table under *Measured facts* shows the bundles of today; the implementer of ticket 01 lists the specs again.
- After ticket 01 the fake can live in a folder's shared helper module, which the hoisted mock could not.
- If an unexpected click-tt call ever hides a bug behind "check failed", add the after-test check that this spec leaves out.
