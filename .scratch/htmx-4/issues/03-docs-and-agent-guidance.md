# 03: Docs and agent guidance for htmx 4

Status: ready-for-agent

**What to build:** The architecture docs and the project-owned agent guidance describe htmx 4 as the code now uses it. The last step is a note to the maintainer. Read `.scratch/htmx-4/spec.md` first.

**Blocked by:** 02 (Vote form on htmx attributes)

- [ ] A new ADR (next free number) records the htmx 4 decisions with their reasons: version 4.0.2 in native idioms, no compatibility extension; the back button reloads the page; how errors reach the error container; the vote form on `hx-trigger` and `hx-sync="this:replace"` with its accepted 409 case; no morph swaps, with the measured reasons from the spec; the file stays hand-vendored.
- [ ] ADR-0028 gets a dated note where it describes htmx 1.9.12 dropping the out-of-band part of a cancelled swap: that behaviour and its workaround are gone.
- [ ] The arc42 sections that name htmx behaviour are updated (mapping: the `app-arc42-docs` skill). At least 02, 05, 06, 08 and 11 mention it today.
- [ ] `CLAUDE.md` (and `AGENTS.md` where it repeats it) no longer says "htmx `defaultSwapStyle` is 'outerHTML'". It names the `htmx-config` meta with `defaultSwap` and `history`, and the *HTMX* bullet under *Framework patterns* matches the new error routing.
- [ ] The project-owned skills `app-route-handlers` and `app-testing` use htmx 4 names where they name events, attributes or config.
- [ ] Not touched here: `.agents/skills/htmx` and `skills-lock.json`. The maintainer installs the htmx 4 guidance.
- [ ] `npm run verify` passes.
- [ ] Last step: tell the maintainer which guidance files changed (path and one line each), and that the generic `htmx` skill is still the old one. Include what was found on 2026-12-25: `skills@1.11.0` finds no skill in `htmx.org@4.0.2` (`skills sync`, `skills add` on the package folder and on `bigskysoftware/htmx` all report no `SKILL.md`); the package ships flat files under `dist/skills/`.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
