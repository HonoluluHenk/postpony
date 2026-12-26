# 10. Quality Requirements

This section records only the quality goals that are **evidenced** by code and ADRs. Performance, availability, and data-residency targets have not been negotiated and are deliberately left unspecified.

## 10.1 Quality tree

### Accessibility

- **Goal:** WCAG 2.2 Level AA (ADR-0004).
- **Scenario:** a screen-reader or keyboard user can complete the entire create → propose → vote → confirm flow.
- **Enforced by:** axe-core audits (`wcag2a/2aa/21a/21aa/22a/22aa`) in the e2e suite, one per distinct page state (the `app-testing` skill), plus dedicated `semantic-structure`, `focus-management`, `responsive` suites. Zero-violation assertion. `layout.e2e.ts` checks that no page cuts off content or a focus ring from 320 px width (WCAG 1.4.10, reflow), through the `toFitTheLayout` matcher.

### Testability

- **Goal:** domain logic is unit-testable without I/O.
- **Scenario:** a developer can exercise any postponement operation (propose, vote, confirm, reopen, delete) with deterministic ids and a fixed clock.
- **Enforced by:** the `newId()`/`now()` seam and `FakePostponementRules`; the pure `session → session` contract.

### Portability

- **Goal:** one codebase runs identically on Node (dev) and Cloudflare Workers (prod).
- **Scenario:** any change must not introduce a Node-only static import that breaks the Worker bundle.
- **Enforced by:** `worker.ts` + `src/index.ts` sharing `buildApp`; dynamic imports for Node-only modules (`pino` external in `vite.config.ts`); the Node-only test switches (e2e test clock, fixture page source) are imported by `src/index.ts` only, which lint and `npm run worker:smoke` check; `npm run worker:build` + `cf deploy --prebuilt --dry-run` in CI; `npm run worker:smoke` runs the built Worker against a local DB before every deploy.

### Deterministic e2e

- **Goal:** integration tests are offline and reproducible.
- **Scenario:** a full e2e run passes with no network access to click-tt.ch.
- **Enforced by:** the fixture page source (Fixture Mode, ADR-0036), which the Node entry wires when `APP_CLICK_TT_FIXTURES_DIR` is set, as it always is in the Playwright webServer env; the canonical E2E container (ADR-0031), one recipe for Node, Chromium, TLS trust, timezone and database in local runs and CI.

### Code coverage

- **Goal (policy):** ≥ 95 % for all metrics (`AGENTS.md`).
- **Status:** **machine-enforced** — via vitest `thresholds` block.

## 10.2 Not specified

The following have no agreed target; they are flagged for later definition rather than invented here:

- **Performance** (latency budgets, throughput).
- **Availability** (uptime SLO, error-budget).
- **Data residency** (beyond the incidental fact that Turso is in AWS eu-west-1).
