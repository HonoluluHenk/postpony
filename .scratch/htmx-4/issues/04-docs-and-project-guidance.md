# 04: Docs and project-owned guidance for htmx 4

Status: done

**What to build:** The architecture docs and the project-owned agent guidance describe htmx 4 as the code now uses it. The last step is a note to the maintainer. Read `.scratch/htmx-4/spec.md` first.

**Blocked by:** 03 (Votes save through htmx attributes)

- [x] A new ADR (next free number) records the htmx 4 decisions with their reasons: version 4.0.2 in native idioms, no compatibility extension; htmx as a pinned devDependency whose minified build is committed as the served copy; the back button reloads the page; thrown errors reach the error container through response headers, and why `hx-status` was rejected; second page regions as `<hx-partial>` instead of `hx-swap-oob`; the vote form on `hx-trigger` and `hx-sync="this:replace"` with its two accepted cases; "Set all" as its own form, applied by the server to the listed dates, an unknown value dropped; the guard between the two vote forms as the tests settled it; no morph swaps, with the measured reasons from the spec.
- [x] ADR-0028 gets a dated note where it describes htmx 1.9.12 dropping the out-of-band part of a cancelled swap: that behaviour and its workaround are gone.
- [x] The arc42 sections that name htmx behaviour are updated (mapping: the `app-arc42-docs` skill). Sections 02, 03, 04, 05, 06, 08, 11 and 12 mention htmx today. Where they name out-of-band swaps, they name `<hx-partial>`.
- [x] The agent guidelines no longer say "htmx `defaultSwapStyle` is 'outerHTML'". They name the `htmx-config` meta element with its two values, and their *HTMX* bullet under *Framework patterns* matches the code.
- [x] The project-owned skills (`app-` prefix) use htmx 4 names where they name events, attributes or config.
- [x] The agent guidelines' *Skills tooling* paragraph says that the four htmx skills are links into the npm package, are not in the skills lock file, and resolve only after `npm ci`.
- [x] Not touched here: the four htmx skills (`htmx-guidance`, `htmx-upgrade-from-htmx2`, `htmx-debugging`, `htmx-extension-authoring`) and the skills lock file. The maintainer set them up in ticket 00.
- [x] `npm run verify` passes.
- [x] Last step: tell the maintainer which guidance files changed in tickets 01 to 04 and 07 (path and one line each).

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Done on 2026-12-26. `npm run verify` is green: 1950 unit and browser specs, 243 of 243 e2e tests, all metrics at or above 98.6%. The ADR is `docs/adr/0036-htmx-4-in-native-idioms.md`.
- The ADR records the code where it differs from this ticket: both vote forms have `hx-sync="#vote-region:replace"`, not `this:replace`; "Set all" locks the vote options, the vote form does not lock "Set all"; the accepted cases are four, not two.
- arc42 section 03 is unchanged: it names HTMX only as a part of the system, which still holds. `docs/ux-guidelines.md` is unchanged too: its focus rule fits htmx 4.
- Corrected on the way: section 08 described the deleted focus record of the vote form (`postpony-vote-focus`) and said that boosted links swap `innerHTML` by default. In htmx 4 they use the configured default, so `hx-swap:inherited="outerHTML"` on the layout container repeats it. The attribute was not removed: this ticket changes no behaviour.
- Not changed: older ADRs that name out-of-band swaps or `htmx:afterSettle` in passing (0007, 0014, 0015, 0018, 0019). They record their time.
- The list of changed guidance files went to the coordinator, who passes it to the maintainer.
