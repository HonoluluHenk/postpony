# 04: Grill: optional htmx 4 extras

Type: grilling
Status: needs-triage

**Blocked by:** 01 (Core migration to htmx 4.0.2)

**Question:** Should PostPony adopt any of these htmx 4 features, which the migration left out on purpose?

- **View transitions** (`htmx.config.transitions = true`): animated swaps through the View Transitions API. Off by default in htmx 4.
- **`hx-preload` extension**: fetches a boosted link's page on `mousedown` or `touchstart`, so navigation feels faster.
- **`hx-browser-indicator` extension**: shows the browser's own loading indicator for htmx requests through the Navigation API. It could replace or complement the global spinner.

Each changes what a user sees or feels. Each needs a UX review, and view transitions need a `prefers-reduced-motion` rule. The two extensions are extra vendored files from `htmx.org@4.0.2` (`dist/ext/`).

Not part of this question: morph swaps (`outerMorph`). They were measured and rejected on 2026-12-25; the reasons are in `.scratch/htmx-4/spec.md`.

## Comments

- Raised while grilling the htmx 4 migration on 2026-12-25. The maintainer asked for this ticket.
