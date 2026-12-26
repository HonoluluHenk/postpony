# 02: One spec per join handler

Status: done

**What to build:** The bundle spec of the join folder is gone. Each of the four join handlers has its own spec beside it, the cases of the join page component sit beside that component, and each behaviour that spans several handlers has one spec named after it. No test changes what it asserts. Follow ticket 01: its *Comments* name the helper module's shape and the proof command. Read `.scratch/split-handler-specs/spec.md` first: *Implementation Decisions* for the rules, *Measured facts* (paragraph *Join*) for the blocks, *Testing Decisions* for the proof.

**Blocked by:** 01 (One spec per Organizer handler)

- [x] Before the first edit, the list of full test names of the join folder and their number are saved as the baseline, with the proof command of ticket 01.
- [x] The four handler `describe`s are each in the spec beside their handler.
- [x] `JoinPage direct render` is in a spec beside the join page component.
- [x] Each of the five other `describe`s (`page head`, `fallback intent through the register step`, `per-team join guard`, `conflict handling`, `simultaneous requests`) is placed by the rules: the spec of the one handler it calls, or a behaviour spec named after it in kebab case. The choice for each is noted under *Comments*.
- [x] Each `describe` keeps its name and each test its name and body. The outer wrapper is dropped. No test sits in another `describe` than before.
- [x] Set-up that two or more specs use (the Player Password and the seeded Postponement) is in the folder's helper module, in the shape ticket 01 settled: no mutable state, every export has a caller. A helper that one spec uses is in that spec.
- [x] No spec of the folder mocks the scraper: the bundle has no such mock today.
- [x] The bundle spec is deleted. Specs that were already beside their module are unchanged.
- [x] Proof: the sorted list of full test names after the move equals the baseline with the outer wrapper's name stripped, and the number of tests is the same. Both numbers are noted under *Comments*.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the helper module included.
- [x] One commit.

## Comments

- Cut from `spec.md` on 2026-12-25. Measured that day: 80 tests in 10 `describe`s.

### Result (2026-12-26)

- **Numbers:** 164 tests in the join folder before and after, 87 of them from the bundle. The name lists are equal.
- **Difference from *Measured facts*:** htmx 4 added an eleventh `describe`, `handleJoinVotePost with "Set all"` (7 tests), so the bundle had 87 tests, not 80. It calls one handler and is in `join-vote-post.spec.ts`. The other counts match.
- **Helper module:** `src/routes/join/__test-utils__/join-session.ts` exports `TOKEN` (the Player Password) and `seedSession`, both moved unchanged. It is not named `join-app.ts`, because it builds no `App`: the specs call the shared `createApp` directly.
- **`seedSession` stays async** and hashes per call, unlike the one in the edit folder: the test bodies `await` it, and a body must not change.
- **Placement of the other `describe`s:**

| `describe`                                  | Spec                                               | Why                                                    |
|---------------------------------------------|----------------------------------------------------|--------------------------------------------------------|
| `per-team join guard`                       | `join-get.spec.ts`                                 | calls only `handleJoinGet`                             |
| `conflict handling`                         | `join-vote-post.spec.ts`                           | calls only `handleJoinVotePost`                        |
| `page head`                                 | `page-head.spec.ts`                                | calls the join, register and vote GET handlers         |
| `fallback intent through the register step` | `fallback-intent-through-the-register-step.spec.ts` | calls the vote GET and register handlers               |
| `simultaneous requests`                     | `simultaneous-requests.spec.ts`                    | sends requests to several handlers through the whole app |

- **One test calls a second handler:** a case in `handleJoinRegisterPost` loops over `handleJoinGet` and `handleJoinRegisterPost`. The `describe` moves as a whole, so it is in `join-register-post.spec.ts`.
- **Left alone:** `join-ical-get.spec.ts` has its own copy of `TOKEN` and `seedSession`. It was already beside its handler, so it is unchanged.
- **Bodies:** compared per `describe` with whitespace removed. Nine are identical. `handleJoinVoteGet` and `handleJoinVotePost` differ only in trailing commas where Prettier joined lines after the lost indentation.
