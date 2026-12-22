# 9. Architecture Decisions

All architecture decisions live in [`docs/adr/`](../adr/), one file per decision, numbered from 0001.

See the [ADR index](../adr/) for the full list and statuses. Note that several early ADRs have been superseded or withdrawn as the system moved from Firestore/Docker to Cloudflare Workers + Turso + SQLite; the supersession chain is recorded in each affected ADR's status.

ADR-0029 records the distinct Venue Occupancy Limit and its organizer-side auto-deselection behavior; ADR-0023 continues to govern team-schedule Clashes.

ADR-0030 records the status-driven, single-column Organizer page and the app-wide UI direction (layout over labels, one primary action per view, sentence case).

ADR-0031 records the canonical containerized E2E recipe: all Playwright tests run over HTTPS in a floating `node:26-bookworm` image built locally and in CI, with test-only certificate trust and manually regenerated screenshot baselines.

ADR-0032 moves the Worker tooling from Wrangler to the `cf` CLI with a Vite (`@cloudflare/vite-plugin`) build, atomic secret upload per deploy, placement next to Turso (AWS eu-west-1), and traces.

ADR-0034 gives every request its own clock (`app.clock()`) and lets the e2e suite move "today" per browser context with a cookie (`APP_TEST_CLOCK`, Node only, fenced out of the Worker by lint and `worker:smoke`).
