# 12: The clipboard spec passes in any test order

Status: ready-for-agent

**What to build:** `src/public/assets/js/ui.spec.js` passes in shuffled order too. Today "initClipboard › writes the dataset value to clipboard" fails when it does not run first in its `describe`. The app is not affected: it calls `initClipboard` once per page.

**Cause (proved on 2026-12-26):** `beforeEach` calls `initClipboard()`, which adds a click listener to `document`, and nothing removes it. The second test runs with two listeners, the third with three. One click then writes to the clipboard two or three times, and the test expects one. In the normal order this test runs first, so it passes.

**Reproduce:** seeds 2 and 3 fail, 1 and 4 pass:

```sh
npx vitest run --coverage.enabled=false --project browser --sequence.shuffle --sequence.seed=2 src/public/assets/js/ui.spec.js
```

**Blocked by:** None.

- [ ] The spec file passes with at least ten different seeds.
- [ ] Each test still proves that one click writes once.
- [ ] The other `describe` blocks of the file that call an `init…` function per test are checked for the same trap. The result is written under *Comments*.
- [ ] No production code changes only for the test.

## Comments

- Found on 2026-12-26 while working on `10-failed-link-says-nothing.md`. That ticket did not cause it: only the order within the `describe` counts.
