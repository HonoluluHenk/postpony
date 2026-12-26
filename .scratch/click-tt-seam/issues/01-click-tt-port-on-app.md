# 01: click-tt behind a port on `App`

Status: ready-for-agent

**What to build:** Handlers read click-tt from `app.clickTT`, a `ClickTT` port with the eight calls of today, and the Schedule Check gets its source from the handler. Tests pass a fake to the mock `App`; no spec mocks the scraper module. The scraper's inside does not change: Fixture Mode stays a branch in the page fetch until ticket 02. Read `.scratch/click-tt-seam/spec.md` first: *Implementation Decisions* (*The port*, *The Schedule Check*, *The fake*), *Measured facts* and *Testing Decisions*. ADR-0036 has the reasons.

**Blocked by:** `split-handler-specs` 01, 02 and 03.

- [ ] Before the first edit, the sorted list of full test names of the unit project and their number are saved as the baseline (JSON reporter, the proof command of `split-handler-specs` ticket 01).
- [ ] The scraper module exports the `ClickTT` port type and the real port: the eight calls with today's names and signatures. It exports no free scraping function. Its types and its two pure helpers (season window, club id of a page) stay exported.
- [ ] `App` has the field `app.clickTT`. The built app passes one instance to every `App`, the error page's included, the way it passes the session store.
- [ ] The four GET steps of the match-finding wizard and the match creation handler call `app.clickTT`. The modules that import only types from the scraper are unchanged.
- [ ] The Schedule Check takes its source as a required argument. Its module default is gone; an adapter from `ClickTT` to the check's two-call port takes its place, and the three call sites in the handlers apply it to `app.clickTT`.
- [ ] The shared test helpers hold one fake: the eight calls as `vi.fn()` members, typed as the mocked `ClickTT`. A call without an answer rejects with an error that names the call. The mock `App` takes a click-tt option and uses a fake without answers when a spec passes none.
- [ ] Every spec that carried a `vi.mock` of the scraper passes the fake and answers it; the mock, its typed handles and its reset are deleted. The list of these specs is noted under *Comments*.
- [ ] The match creation handler's spec has a spec-local helper that answers "click-tt has nothing" (no players, no club id, no venues) in place of the mock's silent defaults.
- [ ] The match-finding wizard's spec passes the real port and keeps its stub of the global `fetch`. The scraper's spec takes the eight calls from the port once at its top; its test bodies are unchanged. The specs that run through the built app are unchanged.
- [ ] No test is added, removed or renamed. Test bodies differ only where a mock was named.
- [ ] Proof: the sorted list of full test names equals the baseline and the number of tests is the same; both numbers are noted under *Comments*. No spec contains a `vi.mock` of the scraper module. No module outside the scraper imports a scraping function from it.
- [ ] Docs: `app.clickTT` is in the seam list of `CODING_STANDARDS.md`; arc42 building blocks and concepts name the port and the fake; the testing skill shows how a handler spec answers click-tt.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the fake in the test helpers included.
- [ ] One commit.

## Comments

- Rewritten from the sketch on 2026-12-26, after the grill of that day.
- Measured that day on `main`, before the split: three specs mock the scraper (edit bundle 16 lines that use the mock, opponent bundle 9, match creation handler's spec 7). The split decides which specs carry the mock when this ticket starts.
- The fake counts for coverage like every helper module. Build the eight rejecting defaults so that no function in it stays uncalled.
- An unexpected call inside a Schedule Check does not turn a test red: the check catches every error and reports "check failed". This is accepted (spec, *The fake*). Leave the existing `not.toHaveBeenCalled()` assertions as they are.
