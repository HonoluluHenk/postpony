# 01: One spec file per Organizer handler

Status: needs-triage

**What to build:** `src/routes/edit/id/edit-handlers.spec.ts` (about 4000 lines) becomes one spec per handler, beside the handler it tests, such as `players-post.spec.ts` beside `players-post.ts`. A reader of one handler opens one short spec. No test changes what it asserts.

**Blocked by:** None.

- [ ] Each `*-post.ts` in `src/routes/edit/id/` that the file covers has its own spec with the cases for that handler.
- [ ] Cases that run through several handlers (sort order, authorization, "the answer to a change") live in one spec named after the behaviour.
- [ ] Shared set-up lives in `src/routes/edit/id/__test-utils__/` (the `app-testing` skill, *Fixture locations*).
- [ ] The number of tests is the same before and after, and `edit-handlers.spec.ts` is gone.
- [ ] `npm run verify:fast` passes; coverage stays at or above 95% for all metrics in every file.

## Comments

- From the retrospective of 2026-12-25: implementers of the captain-command tickets read this file in slices, and large reads exceeded the tool output limit and had to be repeated.
- 2026-12-25: grilled; the result is `../spec.md`. This ticket predates it (edit bundle only, older line count, no blocker on htmx 4) and is cut again from the spec.
