# 04: Docs and project-owned guidance for htmx 4

Status: ready-for-agent

**What to build:** The architecture docs and the project-owned agent guidance describe htmx 4 as the code now uses it. The last step is a note to the maintainer. Read `.scratch/htmx-4/spec.md` first.

**Blocked by:** 03 (Votes save through htmx attributes)

- [ ] A new ADR (next free number) records the htmx 4 decisions with their reasons: version 4.0.2 in native idioms, no compatibility extension; htmx as a pinned devDependency whose minified build is committed as the served copy; the back button reloads the page; thrown errors reach the error container through response headers, and why `hx-status` was rejected; second page regions as `<hx-partial>` instead of `hx-swap-oob`; the vote form on `hx-trigger` and `hx-sync="this:replace"` with its two accepted cases; "Set all" as its own form, applied by the server to the listed dates, an unknown value dropped; the guard between the two vote forms as the tests settled it; no morph swaps, with the measured reasons from the spec.
- [ ] ADR-0028 gets a dated note where it describes htmx 1.9.12 dropping the out-of-band part of a cancelled swap: that behaviour and its workaround are gone.
- [ ] The arc42 sections that name htmx behaviour are updated (mapping: the `app-arc42-docs` skill). Sections 02, 03, 04, 05, 06, 08, 11 and 12 mention htmx today. Where they name out-of-band swaps, they name `<hx-partial>`.
- [ ] The agent guidelines no longer say "htmx `defaultSwapStyle` is 'outerHTML'". They name the `htmx-config` meta element with its two values, and their *HTMX* bullet under *Framework patterns* matches the code.
- [ ] The project-owned skills (`app-` prefix) use htmx 4 names where they name events, attributes or config.
- [ ] The agent guidelines' *Skills tooling* paragraph says that the four htmx skills are links into the npm package, are not in the skills lock file, and resolve only after `npm ci`.
- [ ] Not touched here: the four htmx skills (`htmx-guidance`, `htmx-upgrade-from-htmx2`, `htmx-debugging`, `htmx-extension-authoring`) and the skills lock file. The maintainer set them up in ticket 00.
- [ ] `npm run verify` passes.
- [ ] Last step: tell the maintainer which guidance files changed in tickets 01 to 04 and 07 (path and one line each).

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
