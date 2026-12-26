# 03: Specs reach click-tt through the page source

Status: ready-for-agent

**What to build:** Every spec that needs a click-tt page gets it from a page source, not from a stub of the global `fetch`. The scraper's spec is split three ways, each part beside its module. The match-finding wizard's spec uses the fixture source and loses its own mapping from URL to fixture file. The global `fetch` is stubbed only in the specs of the two modules that wrap it. Tests only: no production code changes, and no test changes what it asserts. Read `.scratch/click-tt-seam/spec.md` first: *Testing Decisions* and *Measured facts*.

**Blocked by:** 02 (Fixture Mode is a page source chosen at start-up)

- [ ] Before the first edit, the list of full test names of the unit project and their number are saved as the baseline.
- [ ] The parser cases of the scraper's spec hand the port an inline page source that returns one page. They stub no global.
- [ ] The status and time-limit cases of the scraper's spec are in a spec beside the HTTP source.
- [ ] The fixture cases and the marker case of the scraper's spec are in a spec beside the fixture source.
- [ ] The match-finding wizard's spec uses the real port over the fixture source. A case that needs an odd page or a failure hands in an inline source. Its own mapping from URL to fixture file is deleted.
- [ ] The global `fetch` is stubbed in two specs only: the HTTP client's and the HTTP source's.
- [ ] Every test keeps its name, and each moved block keeps its `describe` name. No test is added or removed. An assertion on the `fetch` stub ("never fetches") stays only where the stub stays; where it would be lost, the choice is noted under *Comments*.
- [ ] Proof: the cases that left the scraper's spec are found by name in the specs of the two page sources, and the number of tests equals the baseline. Both numbers are noted under *Comments*.
- [ ] No production module changes.
- [ ] Docs: the *Offline tests* part of the testing skill shows the fixture source and the inline source in place of the stub of `fetch`.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file.
- [ ] One commit.

## Comments

- Cut out of ticket 02 on 2026-12-26: the production change and this rewrite do not fit one context together.
- Measured that day on `main`: the scraper's spec has 1024 lines, 15 uses of its `stubHtml` helper and 6 more direct stubs of `fetch`; the wizard's spec has 573 lines and stubs `fetch` in five places.
- The hanging-fetch test helper keeps its callers in the specs of the HTTP client and the HTTP source. The wizard's spec no longer needs it: a source that throws the click-tt time-limit error gives the same page.
- One fixture case asserts that Fixture Mode "has no time limit and never fetches". Beside the fixture source there is no `fetch` stub to assert on; the offline guard of the test set-up already fails any real request.
