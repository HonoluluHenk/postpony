# ADR 0005: E2E Testing Tool - Playwright

## Status
Accepted

## Context
We need a reliable, modern end-to-end (E2E) testing tool to ensure the application's core workflows (rescheduling, voting, invitation) work as expected across different browsers. Furthermore, given our requirement for **WCAG 2.2 AA** compliance, the testing tool should ideally support accessibility auditing.

## Decision
We will use **Playwright** as our primary tool for end-to-end testing.

## Rationale

* **Cross-Browser Support**: Playwright supports all modern rendering engines (Chromium, WebKit, and Firefox)
  out of the box.
* **Reliability**: It features auto-waiting and resilient selectors, reducing test flakiness.
* **Accessibility Testing**: Playwright integrates well with accessibility testing libraries like
  `@axe-core/playwright`, which will help us automate **WCAG 2.2 AA** checks.
* **Mobile Emulation**: It allows us to test the mobile-responsive versions of our application easily.
* **Developer Experience**: High-quality tooling for debugging (Trace Viewer, Codegen) and support for multiple languages.

## Consequences

* The development pipeline (CI/CD) must be configured to run Playwright tests.
* The team will need to learn Playwright's API and best practices for writing E2E tests.
* Accessibility checks will be integrated into the E2E test suite.

## Supplements

Screenshot testing is a natural extension of this decision, not a new architectural one:

* **Visual regression** via `toHaveScreenshot()` is part of the e2e strategy, guarding against unintended UI/CSS drift.
* The default diff threshold lives in `playwright.config.ts` under `expect.toHaveScreenshot.maxDiffPixelRatio: 0.02`.
* Baselines are committed to git. After an intentional visual change, `npm run e2e-baseline` rebuilds the app and regenerates all screenshots with Playwright's `--update-snapshots all`; developers review the image diff before committing.
* Screenshot assertions are **co-located** with existing behavioural tests (e.g. `postponement-editing.e2e.ts`), not kept in a separate directory.

**Chromium only** (2026-12-26, decided by the maintainer): the suite, `npm run verify` and CI run in Chromium. WebKit and Firefox are not tested automatically and get no committed config or npm script. Known cost: faults that only WebKit (every iPhone) shows are found by hand, such as the open ones in `.scratch/htmx-4-follow-ups/`. A ticket that needs another browser runs its tests there once with a temporary Playwright config.

## See also

- [ADR-0020: Vitest Browser Mode for client-side testing](0020-vitest-browser-mode-client-testing.md)
