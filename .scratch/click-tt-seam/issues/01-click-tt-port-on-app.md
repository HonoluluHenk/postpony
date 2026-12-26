# 01: click-tt behind a port on `App`

Status: done

**What to build:** Handlers read click-tt from `app.clickTT`, a `ClickTT` port with the eight calls of today, and the Schedule Check gets its source from the handler. Tests pass a fake to the mock `App`; no spec mocks the scraper module. The scraper's inside does not change: Fixture Mode stays a branch in the page fetch until ticket 02. Read `.scratch/click-tt-seam/spec.md` first: *Implementation Decisions* (*The port*, *The Schedule Check*, *The fake*), *Measured facts* and *Testing Decisions*. ADR-0036 has the reasons.

**Blocked by:** `split-handler-specs` 01, 02 and 03.

- [x] Before the first edit, the sorted list of full test names of the unit project and their number are saved as the baseline (JSON reporter, the proof command of `split-handler-specs` ticket 01).
- [x] The scraper module exports the `ClickTT` port type and the real port: the eight calls with today's names and signatures. It exports no free scraping function. Its types and its two pure helpers (season window, club id of a page) stay exported.
- [x] `App` has the field `app.clickTT`. The built app passes one instance to every `App`, the error page's included, the way it passes the session store.
- [x] The four GET steps of the match-finding wizard and the match creation handler call `app.clickTT`. The modules that import only types from the scraper are unchanged.
- [x] The Schedule Check takes its source as a required argument. Its module default is gone; an adapter from `ClickTT` to the check's two-call port takes its place, and the three call sites in the handlers apply it to `app.clickTT`.
- [x] The shared test helpers hold one fake: the eight calls as `vi.fn()` members, typed as the mocked `ClickTT`. A call without an answer rejects with an error that names the call. The mock `App` takes a click-tt option and uses a fake without answers when a spec passes none.
- [x] Every spec that carried a `vi.mock` of the scraper passes the fake and answers it; the mock, its typed handles and its reset are deleted. The list of these specs is noted under *Comments*.
- [x] The match creation handler's spec has a spec-local helper that answers "click-tt has nothing" (no players, no club id, no venues) in place of the mock's silent defaults.
- [x] The match-finding wizard's spec passes the real port and keeps its stub of the global `fetch`. The scraper's spec takes the eight calls from the port once at its top; its test bodies are unchanged. The specs that run through the built app are unchanged.
- [x] No test is added, removed or renamed. Test bodies differ only where a mock was named.
- [x] Proof: the sorted list of full test names equals the baseline and the number of tests is the same; both numbers are noted under *Comments*. No spec contains a `vi.mock` of the scraper module. No module outside the scraper imports a scraping function from it.
- [x] Docs: `app.clickTT` is in the seam list of `CODING_STANDARDS.md`; arc42 building blocks and concepts name the port and the fake; the testing skill shows how a handler spec answers click-tt.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the fake in the test helpers included.
- [x] One commit.

## Comments

- Rewritten from the sketch on 2026-12-26, after the grill of that day.
- Measured that day on `main`, before the split: three specs mock the scraper (edit bundle 16 lines that use the mock, opponent bundle 9, match creation handler's spec 7). The split decides which specs carry the mock when this ticket starts.
- The fake counts for coverage like every helper module. Build the eight rejecting defaults so that no function in it stays uncalled.
- An unexpected call inside a Schedule Check does not turn a test red: the check catches every error and reports "check failed". This is accepted (spec, *The fake*). Leave the existing `not.toHaveBeenCalled()` assertions as they are.

### Result and handover for tickets 02 and 03 (2026-12-26)

- **Numbers:** 1757 tests in the unit project before and 1757 after. The sorted lists of full test names are equal (`diff` exit code 0). The proof command of `split-handler-specs` ticket 01 ran over the whole unit project, without `DIR` and without a wrapper to strip.
- **Specs that carried a `vi.mock` of the scraper** (five; each now passes the fake): `src/routes/create/scrape/match-post.spec.ts`, `src/routes/edit/id/answer-to-a-change.spec.ts`, `src/routes/edit/id/proposed-dates-post.spec.ts`, `src/routes/edit/id/refresh-clashes-post.spec.ts`, `src/routes/opponent/refresh-clashes-post.spec.ts`. In `match-post.spec.ts` the two `vi.clearAllMocks()` hooks went with the mock: every test gets a new fake.
- **Names:** the real port is `clickTT` in `src/lib/click-tt-scraper.ts`. The fake is `fakeClickTT()` (type `FakeClickTT`) in `src/lib/__test-utils__/click-tt.ts`. The option of the mock `App` is `clickTT`. The Schedule Check's adapter is `clickTtSchedules(clickTT)`. The spec-local helper is `clickTTWithNothing()`.
- **How a spec holds the fake:** the four Schedule Check specs create it inside the test that names it. `match-post.spec.ts` creates it in its `beforeEach`, beside the pinned clock, because its own `createApp` hands it to every app.
- **Folder helpers:** `expectConfirmedChangeRejected` (edit) takes `clickTT` in its options and `expectOpponentConfirmedRejected` (opponent) takes it in a new third argument. Without that, the "not called" assertion of the two "rejects ... without scraping" tests would look at a fake that no app holds.
- **More specs changed than the ticket names**, because the code left no other way:
  - `src/lib/schedule-check.spec.ts`: two tests ("an unreadable team page ...", "an unreadable club page ...") ran the check without a source, on the module default over a stub of the global `fetch`. They now pass `clickTtSchedules(clickTT)` with the real port, like the wizard's spec. The stub stays.
  - `src/app-render.spec.tsx` and `src/app-handler.spec.ts` call `App.create` themselves. It has one more argument, so they pass `fakeClickTT()`.
- **Schedule Check, one change to its inside:** the module default was a covered branch. Without it, the branch coverage of `schedule-check.ts` fell to 94.91% (56 of 59): three fallbacks for a Proposed Date without a result cannot be reached, because a check computes a result for every date. No test can cover them, and this ticket adds none. Two of them (Clashes in `applyClashCheckResult`, Venue Occupancy in `withVenueOccupancy`) are now one lookup, `resultFor`, which throws `InternalError` for a missing result (`CODING_STANDARDS.md`, *Trust boundaries*; the scraper's `cellAt` does the same). Nothing changes for a state that can occur. The other way was a coverage ignore comment. The maintainer decided on 2026-12-26 to keep `resultFor` and its `InternalError`.
- **Coverage of the fake:** the eight defaults share one rejecting function. It is called only by the two "re-check" cases of `answer-to-a-change.spec.ts`, which answer the team schedule but not the club meetings (the accepted hole). A spec that answers them there leaves that function uncalled, and the fake falls below 95%.
- **New log line in the test output:** in those two cases the unanswered call is logged as "Venue occupancy scrape failed" at level `error`. Before, the reset mock answered `undefined` and nothing was logged. The tests assert the same as before.
- **Docs beyond the list:** the dump spec in the `app-update-test-fixtures` skill imported four scraping functions; it now reads them from `clickTT`.
- **For ticket 02:** `buildApp` imports `clickTT` and sets it on the Hono context next to the store; the error page's `App` gets the same instance. This is where the port over a page source goes.
