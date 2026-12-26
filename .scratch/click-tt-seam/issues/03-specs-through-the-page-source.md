# 03: Specs reach click-tt through the page source

Status: done

**What to build:** Every spec that needs a click-tt page gets it from a page source, not from a stub of the global `fetch`. The scraper's spec is split three ways, each part beside its module. The match-finding wizard's spec uses the fixture source and loses its own mapping from URL to fixture file. The global `fetch` is stubbed only in the specs of the two modules that wrap it. Tests only: no production code changes, and no test changes what it asserts. Read `.scratch/click-tt-seam/spec.md` first: *Testing Decisions* and *Measured facts*.

**Blocked by:** 02 (Fixture Mode is a page source chosen at start-up)

- [x] Before the first edit, the list of full test names of the unit project and their number are saved as the baseline.
- [x] The parser cases of the scraper's spec hand the port an inline page source that returns one page. They stub no global.
- [x] The status and time-limit cases of the scraper's spec are in a spec beside the HTTP source.
- [x] The fixture cases and the marker case of the scraper's spec are in a spec beside the fixture source.
- [x] The match-finding wizard's spec uses the real port over the fixture source. A case that needs an odd page or a failure hands in an inline source. Its own mapping from URL to fixture file is deleted.
- [x] The global `fetch` is stubbed in two specs only: the HTTP client's and the HTTP source's.
- [x] Every test keeps its name, and each moved block keeps its `describe` name. No test is added or removed. An assertion on the `fetch` stub ("never fetches") stays only where the stub stays; where it would be lost, the choice is noted under *Comments*. (One test is added on the orchestrator's decision: *Comments*, decision 2.)
- [x] Proof: the cases that left the scraper's spec are found by name in the specs of the two page sources, and the number of tests equals the baseline. Both numbers are noted under *Comments*. (The number is the baseline plus the one new test.)
- [x] No production module changes. (One coverage hint and its two comment lines are deleted on the orchestrator's decision: *Comments*, decision 2.)
- [x] Docs: the *Offline tests* part of the testing skill shows the fixture source and the inline source in place of the stub of `fetch`.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file.
- [x] One commit.

## Comments

- Cut out of ticket 02 on 2026-12-26: the production change and this rewrite do not fit one context together.
- Measured that day on `main`: the scraper's spec has 1024 lines, 15 uses of its `stubHtml` helper and 6 more direct stubs of `fetch`; the wizard's spec has 573 lines and stubs `fetch` in five places.
- The hanging-fetch test helper keeps its callers in the specs of the HTTP client and the HTTP source. The wizard's spec no longer needs it: a source that throws the click-tt time-limit error gives the same page.
- One fixture case asserts that Fixture Mode "has no time limit and never fetches". Beside the fixture source there is no `fetch` stub to assert on; the offline guard of the test set-up already fails any real request.

### Result (2026-12-26)

- **Numbers:** 1757 tests in the unit project before, 1758 after: the baseline plus one new test. The new name is `fixture-backed loading > a URL without a fixture file fails with a plain error, not a click-tt error`. The proof command of `split-handler-specs` ticket 01 ran over the whole unit project with `WRAPPER='click-tt-scraper'`; its `diff` shows that one line and nothing else. The baseline is from commit `cfa8e380`.
- **Moved cases (9), found by name:** the six of `fetchHtml` (three for status and transport, three in `time limit`) are in `src/lib/click-tt-http-source.spec.ts`; the three of `fixture-backed loading` are in `src/lib/click-tt-fixture-source.spec.ts`. Each block keeps its `describe` name and is the top-level block of its spec. The full name therefore loses the prefix `click-tt-scraper`, as the split of the handler specs lost its wrappers; without the `WRAPPER` the `diff` shows the nine names once with and once without that prefix.
- **Three decisions of the orchestrator that the ticket text does not have:**
  1. *A third spec stubbed `fetch` for click-tt pages:* `src/lib/schedule-check.spec.ts` (`stubClickTtPages`, two cases on the real port). The helper is now `clickTtPages(pageFor)`: the Schedule Check's source over the real port over an inline page source. The two cases pass it to the check. Their assertions are unchanged.
  2. *One test is added and one coverage hint is deleted.* The new test hands the fixture source a URL without a fixture file and expects the plain error "No fixture for URL", not a click-tt error. With it the `/* v8 ignore else -- @preserve */` of ticket 02 and its two comment lines are deleted from `fixtureNameForUrl`. This is the only change to a production module and the only new test. The test passed at once: it pins behaviour that ticket 02 built. The maintainer confirmed on 2026-12-26 to keep the test in place of the hint.
  3. *Lint allows the fixture source in specs only.* No `__test-utils__` helper holds it: the wizard's spec and the fixture source's spec import it themselves.
- **"has no time limit and never fetches":** the case moved beside the fixture source and keeps `expect(await fetchLeagues()).not.toHaveLength(0)`. Its `expect(fetch).not.toHaveBeenCalled()` is deleted, because no stub stands there. The meaning is kept by the offline guard (`src/lib/__test-utils__/no-network.ts`): it records every request to a host other than loopback and fails the test in its `afterEach`. A comment in the test says so. A spy on the global `fetch` would have been a third spec that touches the global.
- **Where the moved cases call:** the HTTP source's cases call the source itself, `httpPageSource(…)('https://www.click-tt.ch/index.htm.de')`, in place of `fetchLeagues()` on the port. That URL is the one `fetchLeagues` asks for, so the asserted error, message and cause are the same. The fixture source's three cases still go through the port, because they are about the URLs the port builds; their bodies are unchanged but for the deleted stub assertion. The new test calls the source itself: the port builds no URL without a fixture.
- **Scraper's spec:** one helper, `clickTTOn(html)`, is the port over an inline source that returns `html` for every request. Each `describe` block declares its calls over one fixture page (`fetchMatches` over `team.html`, and so on); a case with a crafted or another page declares its own in the test. The spec's own mapping from URL to fixture file, `stubHtml`, the `beforeEach` stub and the `afterEach` are deleted. It has 804 lines (1019 before).
- **Wizard's spec:** `clickTT` is the real port over the fixture source. `clickTTWithPage(page)` and `failingClickTT(error)` are the inline sources; a case passes one as `clickTT` to its app. The case with the missing opponent wraps the fixture source: an empty page for the group page, the fixture for every other URL. The time-limit case hands in a `ClickTTTimeoutError`. `fixtureForUrl`, the three stub helpers and the `afterEach` are deleted; the spec stubs and spies on nothing.
- **A gap this ticket leaves open:** no case asserts that the HTTP source returns the body of an answered request. Before, every parser case did so on the way. Now the HTTP client's spec proves the body for `fetchText`, and the source's `return` line runs in every case of its spec, so coverage does not show the gap. One more test in the HTTP source's spec would close it; this ticket may add one test only.
- **Coverage** (`npm run test`, lcov): `click-tt-fixture-source.ts` 16 of 16 branches and 21 of 21 lines without the hint; `click-tt-http-source.ts` 4 of 4 branches; `click-tt-scraper.ts` 144 of 151 branches (95.36%), as before; `__test-utils__/click-tt.ts` 3 of 3 functions.
- **Docs beyond the list:** one sentence in `docs/arc42/08-concepts.md` (*click-tt port and fake*) said that three specs use the real port over a stub of the global `fetch`. It now names the page sources.
- **Left as it is:** the doc comment of `fixtureNameForUrl` still says it "mirrors the routing used by the unit-test fixtures". That second mapping is gone with this ticket. The comment is in a production module, which this ticket changes in one place only.
