# 03: Land on main after organizer-redesign

**What to build:** `main` carries the Prettier tooling, a whole-repo reformat that also covers the code organizer-redesign brought in, and a `.git-blame-ignore-revs` that makes `git blame` skip that reformat. Spec: `.scratch/prettier/spec.md`.

Don't rebase the reformat commit from ticket 01; drop it and regenerate it. organizer-redesign adds unformatted code, and rebasing a whole-repo reformat would conflict on nearly every file.

**Blocked by:** 01 (Prettier formats the repo and the gate enforces it), 02 (Claude formats every edit; the IntelliJ skill is gone), and organizer-redesign merged to `main` (outside this feature)

**Status:** done

- [x] organizer-redesign is on `main` before this ticket starts
- [x] The tooling commits of tickets 01 and 02 are rebased onto `main`; the old reformat commit is dropped
- [x] A fresh `style: reformat with prettier` commit holds only the output of `npm run format` on the rebased tree
- [x] A final commit adds `.git-blame-ignore-revs` naming the fresh reformat commit's SHA (written after the last rebase)
- [x] The README tells each clone to run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once
- [x] The arc42 "last verified against commit" line matches the landed state
- [x] `npm run verify` is green on the branch
- [x] `main` is fast-forwarded to the branch (`git merge --ff-only`); the worktree and its branch are removed

## Comments

- 2026-12-20: tickets 01 and 02 are on branch `prettier`. Organizer ticket 41 has landed on `main`; the user decided to wait for ticket 42 as well before this ticket starts.
- When rebasing, keep f41ce62 (eslint directives and the token test, needed for the gate to pass) and the review-fix commits 6ade288 and 1a19591. Drop only f277207, then regenerate the reformat as the last tooling-free commit, so it comes after all tooling (fb7ebc1 sits after it today).
- 2026-12-21: landed. Rebuilt on e5d7a82 with f277207 dropped; the reformat regenerated as b5c45bb (202 files, formatter output only, no extra refactor commit needed); `.git-blame-ignore-revs` and the README blame note in d86d5a4. Gates on d86d5a4: lint, 1531 unit tests, build, 202/202 e2e, no baseline changes. The arc42 "last verified" line is bumped on `main` right after the fast-forward, per the `app-arc42-docs` skill.
