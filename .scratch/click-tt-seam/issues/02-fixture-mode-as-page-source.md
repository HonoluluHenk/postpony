# 02: Fixture Mode is a page source chosen at start-up

Status: ready-for-agent

**What to build:** The click-tt port is built over a page source: a URL in, HTML out. There are two: the HTTP source and the fixture source. The Node entry chooses the fixture source when the fixtures directory is configured; the Worker always gets the HTTP source. The production page fetch has no fixture branch, the scraper imports no config, and the Worker bundle holds neither fixture code nor the e2e error marker. Specs change only where they must; ticket 03 moves them to the new seam. Read `.scratch/click-tt-seam/spec.md` first: *Implementation Decisions* (*The page source*, *Where the page source is chosen*), *Measured facts* and *Testing Decisions*. ADR-0036 has the reasons.

**Blocked by:** 01 (click-tt behind a port on `App`)

- [ ] Before the first edit, the sorted list of full test names of the unit project and their number are saved as the baseline.
- [ ] A page source takes a URL and returns the page's HTML as a string. The port parses it.
- [ ] The HTTP source wraps the HTTP client, takes the time limit as an argument, and turns a refused status and an exceeded time limit into the two click-tt errors of today. Any other error passes through unchanged.
- [ ] The fixture source is a Node-only module with a static import of the file system. It takes the directory as an argument and holds the mapping from URL to fixture file and the e2e error marker, both unchanged. A URL without a fixture file throws a plain error, as today.
- [ ] The real port is built over a page source. The scraper module imports no config and contains no dynamic import; the two lint suppressions of the old import are gone.
- [ ] The built app takes a page source as an option and uses the HTTP source with the configured time limit without one. The Node entry passes the fixture source when the fixtures directory is configured. The Worker entry passes nothing.
- [ ] Lint refuses an import of the fixture source's module anywhere but the Node entry and specs, in the way it guards the test clock.
- [ ] `npm run worker:smoke` fails when the Worker bundle contains `E2E_ERROR`, and prints an "ok" line when it does not.
- [ ] The two specs that run through the built app pass the fixture source to it. No spec writes the fixtures directory or the time limit to the config at run time.
- [ ] The scraper's spec and the match-finding wizard's spec build their port over a page source in their set-up: the HTTP source where a case stubs the global `fetch` (with a short time limit where a case needs one), the fixture source in the scraper spec's fixture block. Their stubs of `fetch` stay; no case moves to another spec.
- [ ] No test is added, removed or renamed. A test body changes only where it wrote the fixtures directory or the time limit to the config.
- [ ] Proof: the sorted list of full test names equals the baseline and the number of tests is the same; both numbers are noted under *Comments*.
- [ ] Docs: the Fixture Mode entry of `GLOSSARY.md` is reworded (the term stays); the arc42 sections that describe Fixture Mode (introduction, context, solution strategy, building blocks, deployment, quality, glossary pointer) match the code; the *Offline tests* part of the testing skill shows the fixture source passed to the built app in place of the config write.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the two page sources included. The e2e suite is unchanged; its Scrape Failure test passes in the final `npm run verify`.
- [ ] One commit.

## Comments

- Cut from `spec.md` on 2026-12-26; narrowed the same day when the spec work was cut out as ticket 03.
- Measured that day on `main`: three specs write the fixtures directory to the config at run time (the two through the built app, and the fixture block of the scraper's spec).
- `src/index.ts` is excluded from coverage, so the choice of the page source there needs no unit test.
- The marker string must appear nowhere else in production code (a config doc included), or the smoke check fails for the wrong reason.
- The time limit is now read once at start-up. A spec that needs a short limit passes it to the HTTP source.
- The two page sources have no spec of their own yet. The cases of the scraper's spec cover them through the port; ticket 03 gives each its spec.
