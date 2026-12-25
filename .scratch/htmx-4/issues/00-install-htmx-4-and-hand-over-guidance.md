# 00: Install htmx 4, then the maintainer updates the htmx guidance

Status: done

**What to build:** htmx 4.0.2 is installed in the repository, and the maintainer has updated the agents' htmx guidance to htmx 4. This is the very first step: every later ticket is implemented with the new guidance in place. There is no verification in this ticket: after it the app loads htmx 4 while its code still speaks htmx 1.9, so the gates are red until ticket 01. Read `.scratch/htmx-4/spec.md` first.

**Blocked by:** None (can start immediately)

- [x] htmx is a devDependency pinned to exactly 4.0.2, so the package and the guidance files it ships are in `node_modules`.
- [x] The vendored htmx file that the layout loads is a copy of the package's minified build, byte for byte. No extension file is copied.
- [x] Nothing else changes: no template, no client script, no test.
- [x] The change is committed on the integration branch, not on `main`.
- [x] No gate runs: not `npm run verify`, not `npm run verify:fast`.
- [x] Then stop and ask the maintainer to update the htmx guidance (the generic htmx skill and the skills lock file). Name the worktree where the package is installed. The agent does not install, write or edit any htmx guidance itself.
- [x] The ticket is done when the maintainer says the guidance is updated.

## Comments

- Asked for by the maintainer on 2026-12-25, after the grill.
- Found on 2026-12-25 with the skills tooling 1.11.0 and htmx 4.0.2 in `node_modules`: its sync from `node_modules` reports "No skills found", and an add from the package folder, from the package's guidance folder and from the htmx repository reports "Skills require a SKILL.md". The package ships flat guidance files: `htmx-guidance.md`, `htmx-upgrade-from-htmx2.md`, `htmx-debugging.md`.
- Done on 2026-12-25. Install: commit `c78a700a`. Guidance: the maintainer removed the generic htmx skill with its lock entry and linked the package's four guidance files as skills (`htmx-guidance`, `htmx-upgrade-from-htmx2`, `htmx-debugging`, `htmx-extension-authoring`), commit `7368fbdf`. The links point into `node_modules` and resolve only after `npm ci`.
