# 01: click-tt behind a port on `App`

Status: needs-triage

**What to build:** Handlers and domain modules reach click-tt through a port that `App` hands out, like the session store and the request clock. Tests pass in a fake; no spec mocks the scraper module. Fixture Mode becomes a second source of pages chosen at start-up, not a branch inside the production fetch.

This is a sketch from the grill of `split-handler-specs` on 2026-12-25. It needs its own grill before it is a spec.

**Blocked by:** `split-handler-specs` (all three tickets). The seam work then edits short specs.

## Why

- `CODING_STANDARDS.md`, *Seams for system resources*: a `vi.mock` signals a missing seam; add the seam, then inject a fake.
- Three specs mock the scraper module today: the edit bundle, the opponent bundle and the match creation handler's spec. After the split the mock is repeated in every spec that reaches click-tt.
- Fixture Mode lives inside the production page fetch: a config branch, a dynamic import of the file system that exists only to keep it out of the Worker bundle, and the e2e error marker that forces a Scrape Failure.

## Facts (2026-12-25)

- The scraper is a module of free functions: leagues, groups, teams, matches, players, club id, venues, club meetings.
- 12 production modules import it: 9 in the match-finding wizard, plus the Schedule Check, the Clash calculation and the Venue Occupancy calculation.

## Sketch

- **Page source** (one operation: URL in, HTML out). The real one wraps the HTTP client. The fixture one reads files and holds the e2e error marker. Chosen where the server is wired, so the file-system import leaves the production path.
- **click-tt port** (the eight domain calls) on `App`. One real implementation over a page source. Fixture Mode is the same implementation over the fixture source, not a second set of eight methods.
- **Test fake** in the shared test helpers, passed to the mock `App`. It replaces every scraper mock.

## Open questions for the grill

- Is the port one interface with eight calls, or two (wizard, Schedule Check)?
- Does the Schedule Check take the port as an argument, or the already fetched schedules as values?
- Where is the page source chosen for the Worker, which has no file system?
- Does the e2e error marker stay, or does the fixture source get a clearer way to force a Scrape Failure?
- ADR and arc42 sections to update.

## Comments
