# 01: Prettier formats the repo and the gate enforces it

**What to build:** A developer runs `npm run format` and the repository comes out in the committed Prettier style. `npm run lint` (and so `npm run verify` and CI) fails as soon as one file is not formatted. The IDE and the docs agree with that style. Spec: `.scratch/prettier/spec.md`.

Work happens on one worktree branch that stays unmerged until ticket 03. Commit the tooling first. Then commit the reformat on its own as `style: reformat with prettier`, containing only the output of `npm run format`. Ticket 03 throws that commit away and regenerates it on top of `main`; here it proves that the gate is green and the reformat changes no behaviour.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Prettier is a dev dependency pinned to exactly `3.10.2` (no range)
- [x] Prettier options: single quotes, print width 100, operator position `start`; everything else at Prettier's defaults
- [x] `.editorconfig` global `max_line_length` is 100; the Markdown section is unchanged
- [x] Prettier skips: all Markdown; `package.json`, `package-lock.json`, `skills-lock.json`; worktrees, `.agents`, `.claude`, `.opencode`, `openspec`, `.scratch`, `docs`, `.mise`; vendored public assets; the scraped click-tt HTML fixtures; `dist`, `coverage`, `playwright-report`, `test-results`, `.wrangler`, `data`
- [x] `npm run format` writes; `npm run lint:format` checks, and it runs as part of `lint:*` (so `lint`, `verify` and the CI lint step include it with no workflow change)
- [x] The tooling commit and the reformat commit are separate; the reformat commit contains formatter output only
- [x] After the reformat, `npm run lint:format` passes; breaking the formatting of one tracked TypeScript file makes it fail and name that file
- [x] `npm run verify` is green after the reformat: unit, browser and e2e tests and the screenshot baselines are unchanged
- [x] The `app-npm-scripts` skill lists `format` and `lint:format`
- [x] The README explains how to turn on IntelliJ's Prettier integration (run on save / on Reformat Code) per machine
- [x] The matching arc42 section(s) name Prettier as the formatter and the format check as part of the lint gate; the "last verified against commit" line is bumped (`app-arc42-docs` skill)

## Comments

- Done on branch `prettier`: 2e3c94d (tooling), f41ce62 (eslint directives and the font-stack test kept valid under Prettier's wrapping; ticket 03 must keep it), f277207 (reformat, formatter output only). Review fixes in 6ade288, 1a19591. `npm run verify` green on 1a19591 (1523 unit, 200 e2e, no baseline changes).
- The arc42 "last verified" bump was reverted after review: the `app-arc42-docs` skill moves it on `main` only, and f277207 is dropped in ticket 03. Ticket 03 sets it.
