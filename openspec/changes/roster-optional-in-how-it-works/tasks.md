# Tasks

## 1. "How it works" copy: roster is optional

Blocked by: none

- [x] 1.1 Replace `workflow_opponent_step1` and `workflow_organizer_step2` in `src/locales/de.json` and `src/locales/en.json` with the exact strings in design.md ("Exact strings"). — verify: `npx vitest run src/locales src/routes/partials src/routes/opponent` is green; `npx prettier --check src/locales/*.json`
- [x] 1.2 `e2e-tests/opponent-captain.e2e.ts`, test "shows the workflow instructions…": assert the first list item reads as visible text "Add to your roster (optional)" and mentions that players add themselves via the invitation link; the count of 4 stays. Do not run the e2e in a subagent: the run happens once in 2.1. — verify: `npx tsc -p tsconfig.e2e.json --noEmit` is clean; the assertion uses role/text, no CSS selector
- [x] 1.3 `e2e-tests/organizer-workflow-guidance.e2e.ts`: after opening "How it works", assert the visible text "Players not on the list add themselves."; the count of 5 stays. Do not run the e2e in a subagent. — verify: `npx tsc -p tsconfig.e2e.json --noEmit` is clean
- [x] 1.4 GLOSSARY.md "Player": add the join-page path ("scraped from click-tt.ch, added by a captain, or added by the Player themselves on the join page"). — verify: the entry matches join-page "New name"
- [x] 1.5 arc42: per the `app-arc42-docs` skill, a copy-only change maps to no section; confirm and touch nothing unless a section quotes the old step text. — verify: `grep -rn "Check your roster\|Aufstellung prüfen" docs/` finds nothing

## 2. Integration

Blocked by: 1

- [ ] 2.1 Regenerate the screenshot baselines that show the open organizer list (`organizer-draft-desktop`, `organizer-draft-phone`) with `npm run e2e-baseline`, review the image diff, and keep only baselines whose change is this copy. Then run the full gate once: `npm run verify` (lint, test with coverage ≥ 95 % on every metric, build, e2e). — verify: `npm run verify` exits 0
- [ ] 2.2 Have the `ux-reviewer` agent review both "How it works" lists in German and English. — verify: the reviewer reports no blocking finding

## Workflow follow-up

- Archive the change with `openspec-archive-change` once it is merged to `main`.
