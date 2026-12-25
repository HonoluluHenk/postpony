# 00: Install htmx 4, then ask the maintainer to update the htmx guidance

Status: ready-for-agent

**What to build:** htmx 4.0.2 is installed in the repository, and the maintainer has updated the agents' htmx guidance to htmx 4. This is the very first step: every later ticket is implemented with the new guidance in place. There is no verification in this ticket: after it the app loads htmx 4 while its code still speaks htmx 1.9, so the gates are red until ticket 01. Read `.scratch/htmx-4/spec.md` first.

**Blocked by:** none

- [ ] `htmx.org` is a devDependency, pinned to exactly `4.0.2`, so the package and the guidance files it ships (`dist/skills/`) are in `node_modules`.
- [ ] `src/public/assets/vendor/js/htmx.min.js` is a copy of `node_modules/htmx.org/dist/htmx.min.js`, byte for byte. No extension file is copied.
- [ ] Nothing else changes: no template, no `ui.js`, no test.
- [ ] The change is committed on the integration branch, not on `main`.
- [ ] No gate runs: not `npm run verify`, not `npm run verify:fast`.
- [ ] Then stop and ask the maintainer to update the htmx guidance (`.agents/skills/htmx`, `skills-lock.json`). Name the worktree where `node_modules/htmx.org` is installed. The agent does not install, write or edit any htmx guidance itself.
- [ ] The ticket is done when the maintainer says the guidance is updated.

## Comments

- Asked for by the maintainer on 2026-12-25, after the grill.
- Found on 2026-12-25 with `skills@1.11.0` and `htmx.org@4.0.2` in `node_modules`: `skills sync` reports "No skills found", and `skills add` on the package folder, on `dist/skills` and on `bigskysoftware/htmx` reports "Skills require a SKILL.md". The package ships flat files: `dist/skills/htmx-guidance.md`, `htmx-upgrade-from-htmx2.md`, `htmx-debugging.md`.
