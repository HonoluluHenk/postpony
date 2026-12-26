# 02: Fixture Mode is a page source chosen at start-up

Status: ready-for-agent

**What to build:** The click-tt port is built over a page source: a URL in, HTML out. There are two: the HTTP source and the fixture source. The Node entry chooses the fixture source when the fixtures directory is configured; the Worker always gets the HTTP source. The production page fetch has no fixture branch, the scraper imports no config, and the Worker bundle holds neither fixture code nor the e2e error marker. Read `.scratch/click-tt-seam/spec.md` first: *Implementation Decisions* (*The page source*, *Where the page source is chosen*), *Measured facts* and *Testing Decisions*. ADR-0036 has the reasons.

**Blocked by:** 01 (click-tt behind a port on `App`)

- [ ] Before the first edit, the list of full test names of the unit project and their number are saved as the baseline.
- [ ] A page source takes a URL and returns the page's HTML as a string. The port parses it.
- [ ] The HTTP source wraps the HTTP client, takes the time limit as an argument, and turns a refused status and an exceeded time limit into the two click-tt errors of today. Any other error passes through unchanged.
- [ ] The fixture source is a Node-only module with a static import of the file system. It takes the directory as an argument and holds the mapping from URL to fixture file and the e2e error marker, both unchanged. A URL without a fixture file throws a plain error, as today.
- [ ] The real port is built over a page source. The scraper module imports no config and contains no dynamic import; the two lint suppressions of the old import are gone.
- [ ] The built app takes a page source as an option and uses the HTTP source with the configured time limit without one. The Node entry passes the fixture source when the fixtures directory is configured. The Worker entry passes nothing.
- [ ] Lint refuses an import of the fixture source's module anywhere but the Node entry and specs, in the way it guards the test clock.
- [ ] `npm run worker:smoke` fails when the Worker bundle contains `E2E_ERROR`, and prints an "ok" line when it does not.
- [ ] The scraper spec's parser cases hand the port an inline page source. Its status and time-limit cases are in the HTTP source's spec, its fixture and marker cases in the fixture source's spec.
- [ ] The match-finding wizard's spec and the two specs that run through the built app use the real port over the fixture source; a case that needs an odd page or a failure hands in an inline source. The wizard spec's own mapping from URL to fixture file is deleted. No spec writes the fixtures directory to the config at run time.
- [ ] The global `fetch` is stubbed in two specs only: the HTTP client's and the HTTP source's.
- [ ] Proof: every test keeps its name; the cases that left the scraper spec are found by name in the specs of the two page sources; the number of tests equals the baseline. Both numbers are noted under *Comments*.
- [ ] Docs: the Fixture Mode entry of `GLOSSARY.md` is reworded (the term stays); the arc42 sections that describe Fixture Mode (introduction, context, solution strategy, building blocks, deployment, quality, glossary pointer) match the code; the *Offline tests* part of the testing skill shows the fixture source and the inline source in place of the two removed patterns.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the two page sources included. The e2e suite is unchanged; its Scrape Failure test passes in the final `npm run verify`.
- [ ] One commit.

## Comments

- Cut from `spec.md` on 2026-12-26.
- Measured that day on `main`: the scraper spec has 1024 lines, 15 uses of its `stubHtml` helper and 6 more direct stubs of `fetch`; three specs write the fixtures directory to the config at run time.
- `src/index.ts` is excluded from coverage, so the choice of the page source there needs no unit test.
- The marker string must appear nowhere else in production code (a config doc included), or the smoke check fails for the wrong reason.
- The time limit is now read once at start-up. A spec that needs a short limit passes it to the HTTP source.
