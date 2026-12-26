# 05: Grill: optional htmx 4 extras

Type: grilling
Status: wontfix

**Blocked by:** 01 (PostPony runs on htmx 4 as before)

**Question:** Should PostPony adopt any of these htmx 4 features, which the migration left out on purpose?

- **View transitions** (the config value `transitions`): animated swaps through the View Transitions API. Off by default in htmx 4.
- **The `hx-preload` extension**: fetches a boosted link's page on `mousedown` or `touchstart`, so navigation feels faster.
- **The `hx-browser-indicator` extension**: shows the browser's own loading indicator for htmx requests through the Navigation API. It could replace or complement the spinner.

Each changes what a user sees or feels. Each needs a UX review, and view transitions need a `prefers-reduced-motion` rule. The two extensions are extra vendored files from the htmx 4.0.2 package.

Not part of this question: morph swaps. They were measured and rejected on 2026-12-25; the reasons are in `.scratch/htmx-4/spec.md`.

## Comments

- Raised while grilling the htmx 4 migration on 2026-12-25. The maintainer asked for this ticket.
- 2026-12-26, decided by the maintainer: none of the three is adopted. The reasons are in `docs/adr/0037-htmx-4-in-native-idioms.md`, *Alternatives considered*. The extensions were judged from their source code; none was tried in the app.
