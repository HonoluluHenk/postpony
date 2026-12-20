# 03: Land on main after organizer-redesign

**What to build:** `main` carries the Prettier tooling, a whole-repo reformat that also covers the code organizer-redesign brought in, and a `.git-blame-ignore-revs` that makes `git blame` skip that reformat. Spec: `.scratch/prettier/spec.md`.

Don't rebase the reformat commit from ticket 01; drop it and regenerate it. organizer-redesign adds unformatted code, and rebasing a whole-repo reformat would conflict on nearly every file.

**Blocked by:** 01 (Prettier formats the repo and the gate enforces it), 02 (Claude formats every edit; the IntelliJ skill is gone), and organizer-redesign merged to `main` (outside this feature)

**Status:** ready-for-agent

- [ ] organizer-redesign is on `main` before this ticket starts
- [ ] The tooling commits of tickets 01 and 02 are rebased onto `main`; the old reformat commit is dropped
- [ ] A fresh `style: reformat with prettier` commit holds only the output of `npm run format` on the rebased tree
- [ ] A final commit adds `.git-blame-ignore-revs` naming the fresh reformat commit's SHA (written after the last rebase)
- [ ] The README tells each clone to run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once
- [ ] The arc42 "last verified against commit" line matches the landed state
- [ ] `npm run verify` is green on the branch
- [ ] `main` is fast-forwarded to the branch (`git merge --ff-only`); the worktree and its branch are removed
