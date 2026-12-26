# 03: One spec per Opponent Captain handler

Status: done

**What to build:** The bundle spec of the Opponent Captain's folder is gone. Each of the five handlers has its own spec beside it, and a behaviour that spans several handlers has one spec named after it. No test changes what it asserts. Follow ticket 01: its *Comments* name the helper module's shape and the proof command. Read `.scratch/split-handler-specs/spec.md` first: *Implementation Decisions* for the rules, *Measured facts* (paragraph *Opponent*) for the blocks, *Testing Decisions* for the proof.

**Blocked by:** 01 (One spec per Organizer handler)

- [x] Before the first edit, the list of full test names of the opponent folder and their number are saved as the baseline, with the proof command of ticket 01.
- [x] The five handler `describe`s are each in the spec beside their handler.
- [x] `sort handling` and `partial page head` are placed by the rules: the spec of the one handler they call, or a behaviour spec named after them in kebab case. The choice for each is noted under *Comments*.
- [x] Each `describe` keeps its name and each test its name and body. The outer wrapper is dropped. No test sits in another `describe` than before.
- [x] Set-up that two or more specs use (the Captain Password, the seeded Postponement, the request that carries the password, the shared "refused" and "announced" assertions) is in the folder's helper module, in the shape ticket 01 settled: no mutable state, every export has a caller. A helper that one spec uses is in that spec.
- [x] Only a spec that reaches click-tt declares the scraper mock and resets it. A per-test hook exists only in a spec that needs it.
- [x] The bundle spec is deleted. Specs that were already beside their module (the iCal Export handler, the page, the view data, the utilities) are unchanged.
- [x] Proof: the sorted list of full test names after the move equals the baseline with the outer wrapper's name stripped, and the number of tests is the same. Both numbers are noted under *Comments*.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the helper module included.
- [x] One commit.

## Comments

- Cut from `spec.md` on 2026-12-25. Measured that day: 43 tests in 7 `describe`s.
- Two handlers here share their file names with handlers of the edit folder (players, refresh of the Schedule Check). The specs sit in their own folder, so the names do not clash.

### Result (2026-12-26)

- **Numbers:** 134 tests in the opponent folder before and after, 43 of them from the bundle. The name lists are equal. htmx 4 did not change the blocks or their test counts.
- **`sort handling`** calls the page's GET handler and the votable handler, so it is a behaviour spec: `sort-handling.spec.ts` (4 tests).
- **`partial page head`** calls only the page's GET handler, so it is in `opponent-get.spec.ts` beside `handleOpponentGet` (6 + 5 tests).
- **Helper module:** `src/routes/opponent/__test-utils__/opponent-app.ts`. It exports `OPPONENT_PASSWORD`, `opponentPasswordHash`, `seedSession`, `opponentApp`, `OPPONENT_CONFIRMED_MESSAGE`, `expectOpponentConfirmedRejected`, `expectForbidden` and `expectOkAndAnnounced`. `OPPONENT_PASSWORD` (`sort-handling`), `opponentPasswordHash` (`refresh-clashes-post`) and `OPPONENT_CONFIRMED_MESSAGE` (`players-post`) have one spec as caller each; they are exported because the helper itself needs them. Unlike in the edit folder the hash is not private, so that `checkedSession` in the refresh block moved unchanged.
- **Scraper mock:** a probe in the old bundle counted the calls per test. Only `handleOpponentRefreshPost` reaches the scraper, so only `refresh-clashes-post.spec.ts` declares the mock; its reset was already inside that `describe`.
- **Bodies:** compared per `describe` with whitespace and trailing commas removed. All 7 are equal.
- **One set-up change:** `expectForbidden` checks status and message with one `toMatchObject` instead of two `as AppError` casts. ESLint forbids type assertions in a helper module, but not in a spec. It asserts the same values.
