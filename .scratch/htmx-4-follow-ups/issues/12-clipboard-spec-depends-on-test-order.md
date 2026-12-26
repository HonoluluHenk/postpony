# 12: The clipboard spec passes in any test order

Status: done

**What to build:** `src/public/assets/js/ui.spec.js` passes in shuffled order too. Today "initClipboard › writes the dataset value to clipboard" fails when it does not run first in its `describe`. The app is not affected: it calls `initClipboard` once per page.

**Cause (proved on 2026-12-26):** `beforeEach` calls `initClipboard()`, which adds a click listener to `document`, and nothing removes it. The second test runs with two listeners, the third with three. One click then writes to the clipboard two or three times, and the test expects one. In the normal order this test runs first, so it passes.

**Reproduce:** seeds 2 and 3 fail, 1 and 4 pass:

```sh
npx vitest run --coverage.enabled=false --project browser --sequence.shuffle --sequence.seed=2 src/public/assets/js/ui.spec.js
```

**Blocked by:** None.

- [x] The spec file passes with at least ten different seeds.
- [x] Each test still proves that one click writes once.
- [x] The other `describe` blocks of the file that call an `init…` function per test are checked for the same trap. The result is written under *Comments*.
- [x] No production code changes only for the test.

## Comments

- Found on 2026-12-26 while working on `10-failed-link-says-nothing.md`. That ticket did not cause it: only the order within the `describe` counts.
- 2026-12-26, implemented in `ui.spec.js` only. `initClipboard()` now runs once in a `beforeAll`, as in the other blocks. One listener is on the page in every test; the first test still asserts exactly one write.
- A second trap, found with seed 24: "initDeleteDialogs › opens dialog on trigger click" failed when "initDeleteDialogs without dialog APIs" ran before it. That test left its trigger button in the page, and the next `querySelector('[data-open-dialog]')` found it first. The block now empties the page after each test.
- The other blocks with an `init…` call per test (`initDeleteDialogs`, `initFocusManagement`, `initSortRadios`, `initPersistedDetails`) stack listeners too, but each extra listener repeats the same result (opens an open dialog, focuses the same heading, sets the same radio, stores the same value) and no test counts calls. Left as they are. `initThemeColor`, `initLanguage` and the picker functions add no listener on `document` or `window`. The remaining blocks already register once, and `initVoteStatus` stubs `addEventListener` for its one extra call.
- Proof: the normal order and the seeds 1 to 150 pass, one run after the other. Before the change, 13 of the seeds 1 to 20 failed.
