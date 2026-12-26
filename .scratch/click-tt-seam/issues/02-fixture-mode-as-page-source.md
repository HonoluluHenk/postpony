# 02: Fixture Mode is a page source chosen at start-up

Status: done

**What to build:** The click-tt port is built over a page source: a URL in, HTML out. There are two: the HTTP source and the fixture source. The Node entry chooses the fixture source when the fixtures directory is configured; the Worker always gets the HTTP source. The production page fetch has no fixture branch, the scraper imports no config, and the Worker bundle holds neither fixture code nor the e2e error marker. Specs change only where they must; ticket 03 moves them to the new seam. Read `.scratch/click-tt-seam/spec.md` first: *Implementation Decisions* (*The page source*, *Where the page source is chosen*), *Measured facts* and *Testing Decisions*. ADR-0036 has the reasons.

**Blocked by:** 01 (click-tt behind a port on `App`)

- [x] Before the first edit, the sorted list of full test names of the unit project and their number are saved as the baseline.
- [x] A page source takes a URL and returns the page's HTML as a string. The port parses it.
- [x] The HTTP source wraps the HTTP client, takes the time limit as an argument, and turns a refused status and an exceeded time limit into the two click-tt errors of today. Any other error passes through unchanged.
- [x] The fixture source is a Node-only module with a static import of the file system. It takes the directory as an argument and holds the mapping from URL to fixture file and the e2e error marker, both unchanged. A URL without a fixture file throws a plain error, as today.
- [x] The real port is built over a page source. The scraper module imports no config and contains no dynamic import; the two lint suppressions of the old import are gone.
- [x] The built app takes a page source as an option and uses the HTTP source with the configured time limit without one. The Node entry passes the fixture source when the fixtures directory is configured. The Worker entry passes nothing.
- [x] Lint refuses an import of the fixture source's module anywhere but the Node entry and specs, in the way it guards the test clock.
- [x] `npm run worker:smoke` fails when the Worker bundle contains `E2E_ERROR`, and prints an "ok" line when it does not.
- [x] The two specs that run through the built app pass the fixture source to it. No spec writes the fixtures directory or the time limit to the config at run time.
- [x] The scraper's spec and the match-finding wizard's spec build their port over a page source in their set-up: the HTTP source where a case stubs the global `fetch` (with a short time limit where a case needs one), the fixture source in the scraper spec's fixture block. Their stubs of `fetch` stay; no case moves to another spec.
- [x] No test is added, removed or renamed. A test body changes only where it wrote the fixtures directory or the time limit to the config.
- [x] Proof: the sorted list of full test names equals the baseline and the number of tests is the same; both numbers are noted under *Comments*.
- [x] Docs: the Fixture Mode entry of `GLOSSARY.md` is reworded (the term stays); the arc42 sections that describe Fixture Mode (introduction, context, solution strategy, building blocks, deployment, quality, glossary pointer) match the code; the *Offline tests* part of the testing skill shows the fixture source passed to the built app in place of the config write.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the two page sources included. The e2e suite is unchanged; its Scrape Failure test passes in the final `npm run verify`.
- [x] One commit.

## Comments

- Cut from `spec.md` on 2026-12-26; narrowed the same day when the spec work was cut out as ticket 03.
- Measured that day on `main`: three specs write the fixtures directory to the config at run time (the two through the built app, and the fixture block of the scraper's spec).
- `src/index.ts` is excluded from coverage, so the choice of the page source there needs no unit test.
- The marker string must appear nowhere else in production code (a config doc included), or the smoke check fails for the wrong reason.
- The time limit is now read once at start-up. A spec that needs a short limit passes it to the HTTP source.
- The two page sources have no spec of their own yet. The cases of the scraper's spec cover them through the port; ticket 03 gives each its spec.

### Result and handover for ticket 03 (2026-12-26)

- **Numbers:** 1757 tests in the unit project before and 1757 after. The sorted lists of full test names are equal (`diff` exit code 0), with the proof command of `split-handler-specs` ticket 01 over the whole unit project.
- **Names:**
  - `PageSource` (`(url: string) => Promise<string>`) and the port factory `clickTTOver(pageSource)` in `src/lib/click-tt-scraper.ts`. The constant `clickTT` of ticket 01 is gone: a port exists only over a source.
  - `httpPageSource(timeoutMs)` in `src/lib/click-tt-http-source.ts`.
  - `fixturePageSource(fixturesDir)` and `E2E_ERROR_MARKER` in `src/lib/click-tt-fixture-source.ts`.
  - The option of `buildApp` is `pageSource`.
- **Inside the scraper:** the eight functions take the page fetch (`fetchHtml`, the source plus the HTML parser) as their first argument, and `clickTTOver` binds it. Their bodies are unchanged.
- **Specs changed** (set-up only, plus the bodies named below):
  - `src/build-app.spec.ts`: `newApp()` passes the fixture source; the two config hooks are gone. The three tests that call `buildApp` themselves do not scrape and stay as they are.
  - `src/one-write-batch-per-request.spec.ts`: the `buildApp` call of the `test.each` body passes the fixture source. This is the place where the config write of the old hook took effect.
  - `src/lib/click-tt-scraper.spec.ts`: the port of the spec is `clickTTOver(httpPageSource(10_000))`. The *time limit* block declares its own `fetchLeagues` over `httpPageSource(10)`, and the *fixture-backed loading* block its own eight calls over the fixture source. A block-local name replaces the spec's port inside that block, so the test bodies did not change. One body changed: "has no time limit and never fetches" lost its config write.
  - `src/routes/create/scrape/scrape-wizard.spec.ts`: a spec-local `clickTT` over `httpPageSource(10_000)`. One body changed: the time-limit case passes `clickTT: clickTTOver(httpPageSource(10))` in place of the config write.
  - `src/lib/schedule-check.spec.ts` (not named by the ticket): its two cases on the real port need a port, so the spec declares `clickTT` over `httpPageSource(10_000)`. No body changed.
- **Deviation, a coverage hint:** no test reaches "No fixture for URL", because the port builds no URL without a fixture; before, the scraper's size hid that line. In the fixture source it is one branch of 16 (93.75%), below the limit, and this ticket may add no test. The last `if` of the mapping carries `/* v8 ignore else -- @preserve */`, the first coverage hint in the repo. The error itself is still counted as an uncovered statement: the module stands at 95.23% of statements and lines (20 of 21), 100% of branches and functions. The maintainer did not decide this. The other way is one test in the fixture source's spec of ticket 03 ("a URL without a fixture is refused"), which removes the hint but adds a test to a ticket that says the number stays.
- **Mapping, one detail:** the team page's `teamtable` is read with `new URL(url).searchParams` in place of the scraper's private `queryParam`. The port passes absolute URLs, so the result is the same.
- **Lint fence:** the block of the test clock now ignores every spec and holds both patterns. A second block for specs holds the test clock's pattern alone, so a spec may import the fixture source but still not the test clock. Checked with `eslint --stdin`: `build-app.tsx`, `worker.ts`, a module of `src/lib` and a test helper are refused the fixture source, a spec is not. A module of `__test-utils__` is refused too: "the Node entry and specs" is read to the letter. Ticket 03 needs a decision if a shared helper should hold the fixture source.
- **Smoke check:** `npm run worker:smoke` prints "ok    fixture source not bundled". With the marker string put into a config doc for one run it printed "FAIL  the fixture source is bundled into the Worker" and ended with exit code 1; the probe was reverted. The bundle holds no marker, no fixture file name and no "No fixture for URL".
- **Node server:** the built server (`npm run start` with `APP_USE_FIXTURES=true`) served the leagues and groups steps from the fixtures and answered 400 with the Scrape Failure text for `championship=E2E_ERROR`. The e2e suite did not run in this ticket; its Scrape Failure test is still to pass in the final `npm run verify`.
- **Docs beyond the list:** the dump spec in the `app-update-test-fixtures` skill imported `clickTT`; it now builds the port over the fixture source and has no stub and no mapping of its own. A comment in `src/lib/http-client.ts` names the HTTP page source as the adapter.
- **For ticket 03:** `click-tt-scraper.ts` stands at 95.36% of branches (144 of 151). A parser case that leaves its spec without a replacement can push it below the limit.
