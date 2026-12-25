# split-handler-specs: one spec per route handler

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25. Every number under *Measured facts* was measured that day on `main` and will drift: the work waits for htmx 4, which edits these specs first.

## Problem Statement

The handlers of the three captain and participant pages are tested in three bundle specs, one per route folder: the Organizer's edit page, the join flow and the Opponent Captain's page. Each bundle holds the cases of every handler in its folder, and cases of modules that are not handlers.

- The edit bundle is about 3300 lines. It does not fit into one file read of an agent (about 36 000 tokens against a limit of 25 000). In the retrospective of 2026-12-25 the implementers of the captain-command tickets reported that they read it in slices, and that large reads ran over the limit and had to be repeated.
- A reader who changes one handler opens a file that tests seven, and searches it for the part that matters.
- The handler under test cannot be told from the file name. The spec of the players handler is "somewhere in the bundle".
- Set-up helpers sit at the top of each bundle, far from the cases that use them, and cannot be reused by a second spec.
- The bundles also hide cases for modules that have no spec of their own (the team votes view, the add-form defaults, the join page component).

## Solution

Every route handler in the three folders gets its own spec beside it, named after it. Cases that run through several handlers get one spec named after the behaviour. Cases for a module that is not a handler move to a spec beside that module. Set-up shared by two or more specs of a folder lives in that folder's test helpers. The three bundle specs are gone.

No test changes what it asserts: the same tests exist before and after, with the same names, and this is proven by comparing the list of test names.

The work runs in three tickets, one per route folder: edit first as the pilot, then join and opponent, which follow what the pilot settled. All of it starts after the htmx-4 integration branch is on `main`.

## User Stories

1. As an implementer who changes one handler, I want its cases in one spec beside it, so that I open one file and read it in one go.
2. As an agent, I want every handler spec to fit into one file read, so that no read runs over the output limit and has to be repeated.
3. As a reader of a handler, I want the spec to carry the handler's name, so that I find it without a search.
4. As a reader of a behaviour that spans several handlers (sort order, authorization, the answer to a change, partial rendering, the Planning Window), I want all its cases in one spec named after the behaviour, so that I see the rule once and whole.
5. As a reader of a module that is not a handler, I want its cases in a spec beside it, so that they are not hidden in a handler spec.
6. As an implementer who writes a new spec in a route folder, I want the folder's shared set-up (a seeded Postponement with the Captain Password, a request that carries the password, the "refused" assertions) in one helper module, so that I import it instead of copying it.
7. As an implementer, I want a helper that only one spec uses to stay in that spec, so that the shared helper module holds nothing I must search for a caller of.
8. As an implementer, I want the shared helpers to hold no state, so that one spec cannot change what another spec sees.
9. As an implementer of a case that needs another "today", I want the clock pinned inside that spec, so that the other specs keep the fixed day.
10. As an implementer, I want a spec that never reaches click-tt to carry no scraper mock, so that the set-up tells me what the cases depend on.
11. As an implementer, I want a spec that does reach click-tt to declare its scraper mock itself, so that the dependency is visible in the file.
12. As the maintainer, I want the same tests before and after, by name and by number, so that I know no case was lost, doubled or renamed.
13. As a reviewer, I want every test body moved unchanged, so that the diff shows only imports, set-up and one level of indentation.
14. As a reviewer, I want each `describe` moved as a whole and under its old name, so that I can check the move block by block.
15. As a reviewer, I want one commit per route folder, so that I review one folder's move at a time.
16. As the maintainer, I want coverage at or above 95% for all metrics in every file after the move, the new helper modules included, so that the gate stays green.
17. As the maintainer, I want the fast gate green after each ticket, so that a broken move is caught before the next one starts.
18. As an implementer of the join or the opponent ticket, I want the pilot's helper shape and proof command to copy, so that I decide nothing twice.
19. As an implementer of htmx 4, I want the bundles untouched until my branch is on `main`, so that I do not merge a 3000-line move into my changes.
20. As an agent who writes a handler test, I want the testing skill to point at a spec that exists, so that the example I am told to follow is there.
21. As a reader of the e2e suite, I want the comment that names a unit test to name the spec the test now lives in, so that I can find it.
22. As a future implementer of the scraper seam, I want the scraper mocks in short, separate specs, so that I can replace each one without reading a bundle.
23. As the maintainer, I want specs that are already beside their handler (the iCal Export handlers, the match creation handler) and the specs of single modules left alone, so that the change stays small.

## Implementation Decisions

### What moves

- The three bundle specs of the edit, join and opponent route folders are split. Nothing else is.
- The unit of the move is a `describe` directly under the bundle's outer wrapper. It moves as a whole. Its name and every test body in it stay as they are. The outer wrapper (`edit handlers`, `join handlers`, `opponent handlers`) is dropped.
- A test that sits directly under the wrapper, outside any `describe`, moves to the spec of the unit it calls.
- No test moves from one `describe` to another, and none is renamed.

### Where a `describe` goes

- It calls one handler (a stray call to the page's GET handler to read the result does not count): the spec beside that handler, named after the handler's file.
- It calls several handlers: one behaviour spec in the same folder, named after the behaviour in kebab case.
- It tests a module that is not a handler: the spec beside that module. If that spec exists, the `describe` is added to it.
- Two `describe`s on one behaviour share one spec: the two Planning Window blocks of the edit bundle do.
- There is no size limit for a resulting spec. All cases of the proposed-dates handler stay in one spec of about 1250 lines; it is not split further.
- The page's GET handler of the edit folder gets no spec of its own: it is only called inside behaviour blocks.

### Shared set-up

- Each of the three folders gets one helper module in a test-helper folder of its own, in the shape of the captain folder's helper. It holds only what two or more specs of the folder use: the test password and its hash, the seeded Postponement, the request that carries the password, the shared "refused" assertions, the fixed day and its date tokens.
- A helper that one spec uses stays in that spec.
- The helper module is stateless. The edit bundle's module-level clock that one block reassigns becomes local to the spec that pins other days; every other spec uses the fixed day.
- Helper modules count for coverage, so every export has a caller.
- The mock of the scraper module cannot be shared, because the test runner hoists it per file. Each spec that reaches the scraper repeats the mock and its reset; a spec that does not reach it carries neither. This repetition is temporary: the scraper seam (see *Out of Scope*) removes it.
- The per-test hooks of a bundle (reset of the scraper mocks, restoring spies, resetting the clock) are repeated in each spec that needs them, and only there.

### Order and tickets

- One ticket per route folder, one commit each: 01 edit, 02 join, 03 opponent.
- 01 is the pilot and is blocked until the htmx-4 integration branch is on `main` (the first box of htmx-4 ticket 06), not until the production release.
- 02 and 03 are blocked by 01 and follow the helper shape and the proof command it settled.
- Ticket 01 also corrects the two places that name the old edit bundle: the testing skill, which shows it as the example of a handler spec and tells readers to copy a helper from it that now lives in the shared test helpers, and one comment in the e2e suite. Archived OpenSpec changes are history and stay as they are.

### Rejected

- **A size cut for all large specs** (unit specs over 1000 lines): considered and dropped. Only the edit bundle runs over the read limit; the specs of single modules already sit beside their module, and splitting them needs another rule.
- **Dealing the tests of a behaviour block out to the handler specs:** each test would need a judgment call and a new name, and the move could no longer be proven by names.
- **Splitting the proposed-dates cases by sub-behaviour:** without a size limit there is no reason; one handler, one spec.
- **Splitting the match-finding wizard's spec:** about 550 lines, four GET steps of one flow, already named after the behaviour.
- **Introducing the scraper seam in the same change:** it changes production code and the set-up of every test that reaches the scraper, so bodies would no longer move unchanged.

## Measured facts

Measured on `main` on 2026-12-25. An implementer takes a fresh baseline at the start of the ticket and does not rely on these numbers.

| Bundle   | Lines | Tests | Handlers | Scraper mock |
|----------|-------|-------|----------|--------------|
| edit     | 3295  | 190   | 7        | yes          |
| join     | 1534  | 80    | 4        | no           |
| opponent | 825   | 43    | 5        | yes          |

The edit bundle has 126 test declarations; the parameterised ones expand to 190 tests. It is the only spec in the repo that runs over the 25 000-token read limit.

Edit, by the rules above:

| Resulting spec                    | Kind      | From (`describe`)                                                                 | Tests |
|-----------------------------------|-----------|-----------------------------------------------------------------------------------|-------|
| `players-post`                    | handler   | `handleEditPlayersPost`                                                           | 8     |
| `proposed-dates-post`             | handler   | `handleEditProposedDatesPost`, `generator date-window validation`, one loose test | 48    |
| `confirm-date-post`               | handler   | `handleConfirmDatePost`                                                           | 12    |
| `proposed-date-delete-post`       | handler   | `handleProposedDateDeletePost`                                                    | 6     |
| `proposed-date-visibility-post`   | handler   | `handleProposedDateVisibilityPost`                                                | 9     |
| `reopen-post`                     | handler   | `handleReopenPost`                                                                | 2     |
| `refresh-clashes-post`            | handler   | `handleRefreshClashesPost`                                                        | 3     |
| `team-votes-view`                 | module    | `buildTeamVotesView`                                                              | 3     |
| `render-edit-partials`            | module    | `addFormDefaults generator range`, one loose test                                 | 5     |
| `partial-rendering`               | behaviour | `partial (HX-Request) fragment rendering`                                         | 15    |
| `sort-persistence`                | behaviour | `sort persistence`                                                                | 10    |
| `answer-to-a-change`              | behaviour | `the answer to a change`                                                          | 15    |
| `organizer-captain-authorization` | behaviour | `organizer-captain authorization`                                                 | 4     |
| `add-dates-open-state`            | behaviour | `"Add dates" open state in the edit-grid partial`                                 | 11    |
| `planning-window`                 | behaviour | `Planning Window ended`, `Planning Window clamped to the half-year`               | 39    |

Join: four handler `describe`s (`handleJoinGet` 6, `handleJoinRegisterPost` 11, `handleJoinVoteGet` 21, `handleJoinVotePost` 11); one module `describe` (`JoinPage direct render` 8, to a spec beside the join page component); five behaviour `describe`s (`page head` 10, `fallback intent through the register step` 1, `per-team join guard` 5, `conflict handling` 1, `simultaneous requests` 6).

Opponent: five handler `describe`s (`handleOpponentGet` 5, `handleOpponentPlayersPost` 15, `handleOpponentVotablePost` 6, `handleOpponentAcceptedPost` 4, `handleOpponentRefreshPost` 3); two `describe`s whose home the implementer settles by the rules from the handlers they call (`sort handling` 4, `partial page head` 6).

## Testing Decisions

This change moves tests and adds none. A good outcome is one where the suite says exactly what it said before.

- **Seam:** unchanged. Handler cases keep calling the handler function with the mock `App` from the shared test helpers, on an in-memory store. No new seam is added. The scraper stays mocked per file until the scraper seam exists.
- **Proof of the move**, per ticket: run the unit project over the route folder with the JSON reporter before the first edit and after the last one. Strip the outer wrapper's name from the full test names of the "before" run, sort both lists, and compare. They are equal, and so is the number of tests. A lost, doubled or renamed test shows as a difference.
- **Bodies unchanged:** the reviewer checks in the diff that test bodies differ only by indentation and line wrapping. Set-up lines change only where a helper is now imported or the clock became local.
- **Gates:** narrow to wide. The new specs and lint on the changed files first, then the route folder, then `npm run verify:fast`, which each ticket must pass. Coverage stays at or above 95% for all metrics in every file; the new helper modules are measured like any module. The e2e suite is not affected and runs once, in the final `npm run verify` on the integration branch.
- **Prior art:** the captain folder's helper module and its two specs show the target shape of a folder helper and of specs that import it. The specs of the iCal Export handlers and of the match creation handler show a handler spec beside its handler.

## Out of Scope

- Production code. No handler, module or type changes.
- New tests, removed tests, renamed tests and changed assertions.
- The specs of single modules, however long (the Proposed Dates section, the vote view, the Opponent Captain's page, the Postponement rules, the session store, the client-side UI script).
- The match-finding wizard's spec and the e2e suite.
- A lint rule or other guard against a spec growing large again.
- The scraper seam: a click-tt port on `App` with a real implementation, Fixture Mode as a second page source, and a fake passed in by the tests. It is recorded as its own feature (`.scratch/click-tt-seam/`) and gets its own grill. It comes after this change and deletes the repeated scraper mocks.

## Further Notes

- The existing ticket in this folder was written before the grill. It covers the edit bundle only and quotes an older line count. The tickets are cut again from this spec.
- If htmx 4 changes the bundles more than expected (new `describe`s, moved cases), the rules above still decide where each block goes; only the tables under *Measured facts* are out of date.
- The order "split first, seam second" is deliberate: the seam work then edits short specs instead of reading a bundle in slices.
