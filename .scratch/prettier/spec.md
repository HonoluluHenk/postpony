# prettier: Prettier Replaces the IntelliJ Formatter

Status: ready-for-agent

## Problem Statement

Code formatting in PostPony depends on IntelliJ. The code style is an IDE-global named scheme that lives only on the developer's machine (`.idea` is not tracked), and agents format through the `app-reformat-files` skill, which needs either the IntelliJ MCP tool (IDE open) or the IntelliJ command-line formatter (IDE closed, same config dir). Nothing outside the developer's own IDE can reproduce the style: CI cannot check it, other agents (OpenCode) cannot apply it, and a fresh machine or a different user gets a different result. Formatting drift is only ever caught by eye, and agents spend steps on a reformat ritual that fails when the IDE is in the wrong state.

## Solution

Prettier becomes the single formatter. Its configuration is committed, its version is pinned, and every party applies the same style:

- Developers run `npm run format`, or let IntelliJ run Prettier on save.
- Claude Code formats each file it edits or writes automatically, through a hook.
- OpenCode formats through its built-in Prettier support.
- The quality gate (`npm run lint`, and therefore `npm run verify` and CI) fails when a file is not formatted.

The whole codebase is reformatted once, in a commit that `git blame` ignores. The change lands after the organizer-redesign branch has reached `main`, so the reformat does not collide with that work.

## User Stories

1. As a developer, I want one committed formatter configuration, so that my machine, CI and every agent produce the same formatting.
2. As a developer, I want to run `npm run format`, so that I can format the whole repository in one command.
3. As a developer, I want `npm run lint` to fail on an unformatted file, so that formatting drift never reaches `main`.
4. As a developer, I want the format check to be part of `npm run verify`, so that the full gate covers formatting without a separate step.
5. As a developer, I want CI to reject unformatted code without a new workflow step, so that the pipeline stays as it is.
6. As a developer, I want the Prettier version pinned exactly, so that a Prettier release never turns the gate red without a code change.
7. As a developer, I want lines wrapped at 100 characters, so that diffs stay readable side by side.
8. As a developer, I want single quotes in TypeScript and JavaScript, so that the reformat keeps the quote style the code already uses.
9. As a developer, I want binary and logical operators at the start of a wrapped line, so that long conditions read top-down.
10. As a developer, I want `.editorconfig` to use the same 100-character line length, so that the IDE's guide and soft-wrap agree with Prettier.
11. As a developer, I want README instructions for turning on Prettier in IntelliJ, so that the IDE formats on save the same way the gate checks.
12. As a developer, I want Markdown files left alone, so that ADRs, arc42, specs, tickets and skills keep their hand-written layout and 4-space nested lists.
13. As a developer, I want the scraped click-tt HTML fixtures left byte-exact, so that the scraper tests keep reading exactly what the live site served.
14. As a developer, I want vendored assets (BeerCSS, air-datepicker and the like) left alone, so that upstream files stay diffable against their releases.
15. As a developer, I want `package.json` and the lockfiles left alone, so that npm stays the only tool that writes them.
16. As a developer, I want worktrees, agent folders, OpenSpec, scratch, docs, mise locks and build/test output skipped, so that `npm run format` touches only project source and config.
17. As a developer, I want the one-time reformat in its own commit, so that it can be reviewed as "formatter output only".
18. As a developer, I want `git blame` to skip the reformat commit, so that blame still points at the commit that changed the logic.
19. As a developer, I want the reformat to land after organizer-redesign is on `main`, so that the open branches don't hit a conflict on nearly every file.
20. As a Claude Code session, I want each file I edit or write to be formatted right away, so that I never need a separate reformat step.
21. As a Claude Code session working in a worktree, I want the edited file formatted with that worktree's Prettier, config and ignore file, so that the main checkout's ignore rule for `worktrees/` doesn't skip my edits.
22. As a Claude Code session, I want to see Prettier's error when it cannot parse the file I just wrote, so that I can fix the syntax at once.
23. As a Claude Code session, I want my edit kept when Prettier refuses it, so that a parse error never loses work.
24. As a Claude Code session, I want files Prettier ignores or doesn't know to pass through silently, so that edits to Markdown, shell scripts or SQL don't produce noise.
25. As a Claude Code session, I want the hook never to download anything, so that it works offline and in a worktree without `node_modules`.
26. As an OpenCode session, I want my edits formatted by OpenCode's built-in Prettier support, so that I follow the same style without extra setup.
27. As any agent, I want the format check in the lint gate as a safety net, so that a file my tooling missed is still caught before it lands.
28. As an agent following the quality-gate rule, I want the narrow first step to include `prettier --check` on the changed files, so that I catch formatting next to ESLint instead of at the full gate.
29. As an agent, I want the `app-reformat-files` skill gone, so that I don't run an IntelliJ ritual that no longer applies.
30. As an agent, I want the npm script reference to list `format` and `lint:format`, so that I know how to format and check.
31. As a maintainer, I want the arc42 docs updated, so that the architecture documentation describes the real tooling.
32. As a maintainer, I want `jq` pinned in the project's `mise.toml`, so that the hook's only extra dependency comes from the reproducible toolchain.

## Implementation Decisions

- **Formatter**: Prettier, added as a dev dependency pinned to exact version `3.10.2` (no range), installed through npm like the other dev tools.
- **Prettier options**: single quotes, print width 100, operator position at the start of the line (`experimentalOperatorPosition: start`). Every other option stays at Prettier's default (semicolons on, trailing commas `all`, bracket spacing on). So the reformat turns `{name}` into `{ name }`, moves a `{` that stands alone after `)` up onto the `)` line, and adds `;` to members of object type literals.
- **EditorConfig**: the global `max_line_length` changes from 120 to 100. The Markdown section stays as it is.
- **Ignore list**: Prettier skips
  - all Markdown files
  - `package.json`, `package-lock.json`, `skills-lock.json`
  - worktrees, `.agents`, `.claude`, `.opencode`, `openspec`, `.scratch`, `docs`, `.mise`
  - vendored assets under the public assets folder, and the scraped click-tt HTML fixtures
  - build, test and runtime output: `dist`, `coverage`, `playwright-report`, `test-results`, `.wrangler`, `data`

  Prettier still formats TypeScript/TSX, JavaScript/MJS, the project's own CSS, the locale JSON files, the tsconfig files, the OpenCode config and the CI workflow YAML.
- **ESLint**: unchanged. The config only uses typescript-eslint's `stylisticTypeChecked`, which has no formatting rules, so there is nothing to conflict with Prettier and no `eslint-config-prettier` is needed.
- **npm scripts**:
  - `format` writes Prettier's output over the repository.
  - `lint:format` checks it. It is part of the `lint:*` group, so `npm run lint`, `npm run verify` and the existing CI lint step all run it.
- **Claude Code hook**: a `PostToolUse` hook on `Edit|Write` in the project's Claude settings runs a small shell script (~10 lines). The script:
  - reads `tool_input.file_path` from the hook JSON on stdin with `jq`
  - finds the checkout holding the file with `git rev-parse --show-toplevel`, run from the file's directory
  - runs that checkout's own `node_modules/.bin/prettier` with `--write --ignore-unknown`, from that checkout's root, so its config and ignore file apply
  - exits 0 when the file is formatted, when it is ignored or of an unknown type, when it is outside any git checkout, or when that checkout has no installed Prettier
  - exits 2 with Prettier's message on stderr when Prettier refuses the file. Claude Code shows that message to Claude, and the edit stays.
  - never calls `npx` or anything else that could download.

  spieleliste's TypeScript hook script was weighed and rejected as more than this repo needs.
- **jq**: pinned in the project's `mise.toml`.
- **OpenCode**: no configuration. Its built-in formatter runs Prettier when the project declares it.
- **IntelliJ**: the `app-reformat-files` skill, its CLI-fallback reference and its `.claude/skills` link are deleted. `.idea` stays untracked. The README explains how to turn on IntelliJ's Prettier integration (run on save / on Reformat Code) per machine.
- **Agent guidelines**: the "quality gates narrow to wide" rule in CLAUDE.md names `npx prettier --check <file>` next to `npx eslint <file>` for the narrow step.
- **Docs**: the `app-npm-scripts` skill lists `format` and `lint:format`. The matching arc42 section(s) describe Prettier as the formatter and the format check as part of the lint gate, and the "last verified against commit" line is bumped (see the `app-arc42-docs` skill).
- **Delivery**: one worktree branch, prepared now, rebased and fast-forwarded onto `main` only after organizer-redesign has landed. Three commits, in this order:
  1. Tooling and docs: dependency, config, ignore file, scripts, hook, EditorConfig, mise, skill deletion, README, CLAUDE.md, npm-scripts skill, arc42.
  2. `style: reformat with prettier`: only the output of `npm run format`, nothing else.
  3. `.git-blame-ignore-revs` naming commit 2's SHA. Written after the final rebase, because rebasing rewrites SHAs.

  The tooling may span more than one commit (one per ticket). Don't rebase the reformat commit onto the new `main`; drop it and regenerate it there, because organizer-redesign brings in code that isn't formatted yet.

  A trial run on the current tree changed about 190 files (+22k / −15k lines), so commit 2 is large by design.

## Testing Decisions

- A good test here checks the behaviour a developer or agent sees (the gate passes or fails, a file ends up formatted or untouched, an error reaches Claude), not how the script is written.
- **Seam 1, the gate (automated)**: after commit 2, `npm run lint:format` passes on the whole tree. Breaking the formatting of one tracked TypeScript file makes it fail and name that file. Because the check sits inside `lint:*`, `npm run verify` and the CI lint step cover it without a new test. Commit 2 must leave `npm run verify` green: the reformat is behaviour-neutral, so unit, browser and e2e tests and screenshot baselines stay as they are.
- **Seam 2, the hook (manual)**: there is no unit test, because Vitest coverage and `tsc` only cover `src/`. Check the hook by hand by piping hook JSON into the script:
  - a misformatted file in the main checkout gets formatted, exit 0
  - a misformatted file inside a worktree gets formatted with that worktree's Prettier, exit 0
  - a Markdown file and a click-tt fixture stay byte-identical, exit 0
  - a file of unknown type (`.sql`) stays untouched, exit 0
  - a TypeScript file with a syntax error stays as written, exit 2, Prettier's message on stderr
  - a path outside any checkout gives exit 0 and no output
- **Coverage**: unaffected. Nothing under `src/` changes behaviour, and the ≥ 95 % thresholds still apply to `src/`.
- **Prior art**: spieleliste uses the same split. Prettier `--check` is its first CI gate, and its Claude `PostToolUse` hook formats each edited file with the Prettier of the checkout that holds the file.

## Out of Scope

- Formatting Markdown, shell scripts, SQL migrations, HTML fixtures, vendored assets or the npm manifest and lockfiles.
- Prettier plugins (import sorting, Tailwind class sorting, etc.).
- Tracking `.idea` or committing an IntelliJ code-style scheme.
- Formatter hooks for agents other than Claude Code and OpenCode (`.codex` and `.gemini` are empty).
- Git pre-commit hooks (husky, lint-staged): the lint gate and the agent hook cover the need.
- An automated test for the hook script.
- Reformatting the open organizer-redesign branches. They land first, on the IntelliJ style, and the reformat follows on `main`.

## Further Notes

- Reference setup: the sibling project spieleliste (Prettier `3.10.2`, `singleQuote`, `printWidth: 100`, `experimentalOperatorPosition: start`, `format` / `format:check` scripts, ignore file skipping `*.md`, Claude `PostToolUse` formatting hook).
- After commit 3 lands, each clone runs `git config blame.ignoreRevsFile .git-blame-ignore-revs` once. GitHub's blame view picks the file up automatically. Mention this in the README next to the IntelliJ setup.
- A worktree only gets automatic formatting once its `node_modules` exists (the `app-setup-worktree` skill installs it). Until then the hook does nothing, and the lint gate catches any unformatted file.
