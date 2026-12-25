# 02: One spec per join handler

Status: ready-for-agent

**What to build:** The bundle spec of the join folder is gone. Each of the four join handlers has its own spec beside it, the cases of the join page component sit beside that component, and each behaviour that spans several handlers has one spec named after it. No test changes what it asserts. Follow ticket 01: its *Comments* name the helper module's shape and the proof command. Read `.scratch/split-handler-specs/spec.md` first: *Implementation Decisions* for the rules, *Measured facts* (paragraph *Join*) for the blocks, *Testing Decisions* for the proof.

**Blocked by:** 01 (One spec per Organizer handler)

- [ ] Before the first edit, the list of full test names of the join folder and their number are saved as the baseline, with the proof command of ticket 01.
- [ ] The four handler `describe`s are each in the spec beside their handler.
- [ ] `JoinPage direct render` is in a spec beside the join page component.
- [ ] Each of the five other `describe`s (`page head`, `fallback intent through the register step`, `per-team join guard`, `conflict handling`, `simultaneous requests`) is placed by the rules: the spec of the one handler it calls, or a behaviour spec named after it in kebab case. The choice for each is noted under *Comments*.
- [ ] Each `describe` keeps its name and each test its name and body. The outer wrapper is dropped. No test sits in another `describe` than before.
- [ ] Set-up that two or more specs use (the Player Password and the seeded Postponement) is in the folder's helper module, in the shape ticket 01 settled: no mutable state, every export has a caller. A helper that one spec uses is in that spec.
- [ ] No spec of the folder mocks the scraper: the bundle has no such mock today.
- [ ] The bundle spec is deleted. Specs that were already beside their module are unchanged.
- [ ] Proof: the sorted list of full test names after the move equals the baseline with the outer wrapper's name stripped, and the number of tests is the same. Both numbers are noted under *Comments*.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the helper module included.
- [ ] One commit.

## Comments

- Cut from `spec.md` on 2026-12-25. Measured that day: 80 tests in 10 `describe`s.
