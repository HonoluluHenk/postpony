# 01: One spec per Organizer handler

Status: done

**What to build:** The bundle spec of the Organizer's edit folder is gone. Each handler has its own spec beside it, each behaviour that spans several handlers has one spec named after it, and the cases of the two modules that are not handlers sit beside those modules. A reader of one handler opens one spec. No test changes what it asserts. This ticket is the pilot: it settles the shape of a folder's helper module and the proof command that tickets 02 and 03 copy. Read `.scratch/split-handler-specs/spec.md` first: *Implementation Decisions* for the rules, *Measured facts* for the expected result, *Testing Decisions* for the proof.

**Blocked by:** htmx-4 ticket 06, first box: the htmx-4 integration branch is on `main`. Not the production release.

- [x] Before the first edit, the list of full test names of the edit folder and their number are saved as the baseline (unit project, JSON reporter).
- [x] Every `describe` directly under the bundle's outer wrapper has moved as a whole to the spec the rules give it: one handler, the spec beside that handler; several handlers, one behaviour spec; a module that is not a handler, the spec beside that module. The two tests outside any `describe` are in the spec of the unit they call.
- [x] The result matches the table under *Measured facts*. Where htmx 4 changed the bundle, the rules decide and the difference is noted under *Comments*.
- [x] Each `describe` keeps its name and each test its name and body. The outer wrapper is dropped. No test sits in another `describe` than before.
- [x] The folder has one helper module in a test-helper folder of its own. It holds only what two or more specs use, has no mutable state, and every export has a caller. A helper that one spec uses is in that spec.
- [x] The clock that one block reassigns is local to the spec that pins other days. Every other spec uses the fixed day.
- [x] Only a spec that reaches click-tt declares the scraper mock and resets it. A per-test hook exists only in a spec that needs it.
- [x] The bundle spec is deleted.
- [x] Proof: the sorted list of full test names after the move equals the baseline with the outer wrapper's name stripped, and the number of tests is the same. Both numbers are noted under *Comments*.
- [x] The testing skill names a handler spec that exists as its example, and its pointer to the mock `App` helper names where that helper lives. The comment in the e2e suite that cites a unit test names the spec the test is in now.
- [x] *Comments* records the helper module's name and what it exports, and the exact proof command, for tickets 02 and 03.
- [x] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file, the helper module included.
- [x] One commit.

## Comments

- From the retrospective of 2026-12-25: implementers of the captain-command tickets read the bundle in slices, and large reads exceeded the tool output limit and had to be repeated.
- Decisions grilled with the maintainer on 2026-12-25; rewritten from `spec.md` that day. The former text covered the same folder with fewer rules and no blocker.
- The bundle does not fit into one file read. Move each block by its line range; only the set-up at the top and the imports each new spec needs have to be read closely.

### Result and handover for tickets 02 and 03 (2026-12-26)

- **Numbers:** 378 tests in the edit folder before and after, 190 of them from the bundle. The name lists are equal. The 15 specs and their test counts match the table under *Measured facts*; htmx 4 changed nothing there.
- **Helper module:** `src/routes/edit/id/__test-utils__/edit-app.ts`, named after the folder's request helper. It exports `FIXED_TODAY_ISO`, `CHECKED_NOW`, `FROM_TOKEN`, `TO_TOKEN_ANCHOR`, `ORGANIZER_PASSWORD`, `createApp` (fixed day, no password), `editApp` (the same with the password), `seedSession` and `expectConfirmedChangeRejected`. The password hash stays private to it. `FIXED_TODAY_ISO` has one spec as caller (`proposed-dates-post`); it is exported because the helper itself pins the day with it.
- **Clock:** there is no reassigned clock left. `editApp` pins the fixed day and an option replaces it, so `seeded` in `planning-window.spec.ts` passes `clock: zurichClockAt(...)` instead of assigning a variable.
- **Scraper mock:** a probe in the old bundle listed the tests that called it. They are in `proposed-dates-post`, `refresh-clashes-post` and `answer-to-a-change`; only these declare the mock and reset it in `beforeEach`.
- **`vi.restoreAllMocks()` is gone:** every spy sits on the `app.store` of its own test, so nothing outlives the test. The captain specs do the same. A spy on a shared object would need the hook.
- **Bodies:** compared per top-level block with whitespace and trailing commas removed. The only difference is the clock in `seeded`.

Proof command, run from the repo root in `bash` or `zsh`. Set `DIR` and `WRAPPER` (`join handlers`, `opponent handlers`), and `OUT` to a directory outside the repo. Run `list before` before the first edit and `list after` after the last one; an empty `diff` with exit code 0 is the proof.

```sh
DIR=src/routes/edit/id WRAPPER='edit handlers' OUT=/path/outside/the/repo
list() {
  npx vitest run --project unit --coverage.enabled=false --reporter=json --outputFile="$OUT/$1.json" "$DIR" &&
    jq -r --arg w "$WRAPPER" '.testResults[].assertionResults[]
      | (.ancestorTitles | if .[0] == $w then .[1:] else . end) + [.title] | join(" > ")' \
      "$OUT/$1.json" | sort > "$OUT/$1.txt"
}
list before
list after
wc -l "$OUT/before.txt" "$OUT/after.txt"
diff "$OUT/before.txt" "$OUT/after.txt"
```
