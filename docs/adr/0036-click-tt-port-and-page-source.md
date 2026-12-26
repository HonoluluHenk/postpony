# ADR 0036: click-tt Behind a Port on `App`; Fixture Mode Is a Page Source Chosen at Start-up

## Status

Accepted (2026-12-26). Not built yet: the two tickets of `.scratch/click-tt-seam/` build it after htmx 4 and the split of the handler specs. Follows the pattern of the request clock (ADR-0034); ADR-0024 (scrape-only match creation) stays as it is.

## Context

Handlers and the Schedule Check called click-tt through free functions of the scraper module. A test had no place to hand in another click-tt, so three specs replaced the module with `vi.mock`, two stubbed the global `fetch`, and three switched Fixture Mode on through the config at run time. `CODING_STANDARDS.md` reads a mocked module and a stubbed global as a missing seam.

Fixture Mode was a branch inside the production page fetch: a config read on every fetch, a non-literal dynamic import of the file system to keep it out of the Worker bundle, and the e2e error marker that forces a Scrape Failure. The Worker never runs Fixture Mode but shipped the branch and the marker.

## Decision

**One click-tt port on `App`.** Handlers read click-tt from `app.clickTT`, a `ClickTT` with the eight calls the scraper had as free functions, under the same names and signatures. There is one instance per app, like the session store. The scraper module exports the port and its types, and no free scraping function, so a handler cannot go around the port.

**The Schedule Check keeps its own narrow port.** It sees two calls, takes them as a required argument, and still decides what it fetches. The handlers pass `app.clickTT` through a small adapter.

**Tests pass a fake.** The shared test helpers hold one fake: eight `vi.fn()` members that reject until a test gives them an answer. The mock `App` uses it by default.

**Fixture Mode is a page source.** Under the port sits a page source: a URL in, HTML out, click-tt errors thrown by the source. There are two: the HTTP source over the HTTP client, and the fixture source over files, which holds the e2e error marker. The port is the same for both. The page sources take their settings as arguments; the scraper reads no config.

**The entry file chooses.** The Node entry passes the fixture source to the built app when the fixtures directory is configured. The Worker entry passes nothing and gets the HTTP source. Lint lets only the Node entry and specs import the fixture source, and `npm run worker:smoke` fails when the Worker bundle contains the marker string.

## Consequences

- No spec mocks the scraper module or writes Fixture Mode to the config. The global `fetch` is stubbed only in the specs of the HTTP client and the HTTP page source.
- A handler spec that passes no fake fails on a click-tt call, except inside a Schedule Check, which catches every error and reports the check as failed. The specs keep their explicit "not called" assertions there.
- The click-tt time limit is read once at start-up, not on every request.
- The Worker bundle holds neither fixture code nor the marker.
- A new click-tt call is added in three places: the port, the scraper and the fake.

## Alternatives considered

- **Two ports, one for the match-finding wizard and one for the Schedule Check.** The matches call serves both. Rejected for one port and a narrow view.
- **Pass fetched schedules to the Schedule Check as values.** The handlers would have to know which sources a reason fetches and what happens when one fails. Rejected.
- **A domain-shaped redesign of the eight signatures.** Rewrites the wizard, the scraper spec and every call assertion without a gain. Rejected; the calls moved as they were.
- **A hand-written fake with fixed answers and a call log**, like the Schedule Check's own. It needs a typed call log to keep the argument assertions. Rejected for `vi.fn()` members.
- **A second click-tt implementation for Fixture Mode.** Eight more methods to keep in step. Rejected for one page source.
- **A request-scoped switch for the Scrape Failure**, a cookie like the test clock. It needs a page source per request, for one e2e test. Rejected; the marker stayed and moved out of production code.
- **Choose the page source inside the scraper from the config** (the old way). It keeps the fixture branch and the file-system import in the production path. Dropped.
