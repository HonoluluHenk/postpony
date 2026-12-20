# 02: Claude formats every edit; the IntelliJ skill is gone

**What to build:** Each file a Claude Code session edits or writes is formatted right away by a `PostToolUse` hook, using the Prettier, config and ignore file of the checkout that holds the file (main checkout or worktree). When Prettier cannot parse the file, the edit stays and Claude sees Prettier's error. The IntelliJ reformat skill no longer exists, and the agent guidelines point at Prettier. Spec: `.scratch/prettier/spec.md`.

Same worktree branch as ticket 01.

**Blocked by:** 01 (Prettier formats the repo and the gate enforces it)

**Status:** done

- [x] The project's Claude settings carry a `PostToolUse` hook on `Edit|Write` that runs a small shell script
- [x] The script reads `tool_input.file_path` with `jq`, finds the file's checkout with `git rev-parse --show-toplevel` from the file's directory, and runs that checkout's own `node_modules/.bin/prettier --write --ignore-unknown` from that checkout's root
- [x] The script never calls `npx` or anything else that could download
- [x] `jq` is pinned in the project's `mise.toml`
- [x] Manual check, misformatted file in the main checkout: formatted, exit 0
- [x] Manual check, misformatted file inside a worktree: formatted with that worktree's Prettier, exit 0
- [x] Manual check, a Markdown file and a click-tt fixture: byte-identical, exit 0
- [x] Manual check, a `.sql` file: untouched, exit 0
- [x] Manual check, a TypeScript file with a syntax error: kept as written, exit 2, Prettier's message on stderr
- [x] Manual check, a path outside any git checkout, or a checkout without installed Prettier: exit 0, no output
- [x] The `app-reformat-files` skill, its CLI-fallback reference and its `.claude/skills` link are deleted; `npm run lint:skills` stays green
- [x] The "quality gates narrow to wide" rule in CLAUDE.md names `npx prettier --check <file>` next to `npx eslint <file>`
- [x] arc42 mentions the formatting hook; the "last verified against commit" line is bumped
- [x] `npm run lint` is green

## Comments

- Done on branch `prettier`: fb7ebc1 (hook, jq pin, skill deletion, CLAUDE.md, arc42). Review fix 1a19591: the hook exits 0 with a stderr note when `jq` or `node` is missing, so a missing toolchain never blocks an edit. Manual checks all passed (see the ticket's list).
- The arc42 "last verified" bump was reverted for the same reason as in ticket 01; ticket 03 sets it.
