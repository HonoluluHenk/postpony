# 06: One layout check on every page, from 320 px

Status: done

**What to build:** An automatic check that fails when a page cuts off content or a focus ring. It runs on every page and status, at the smallest supported width and in German. 320 px becomes the smallest supported width (decided with the user, 2026-12-26; WCAG 2.2 AA reflow, ADR-0004).

**Why:** Tickets 01 to 05 passed every check we have.

- The sideways-scroll assertions (`scrollWidth <= innerWidth`) are nearly blind. `.container { overflow-x: clip }` keeps the page from scrolling even when content is cut.
- The smallest tested width is 360 px. German is tested only in single tests.
- Focus, scroll position and open tooltips do not show in the full-page screenshots, and these allow a 2 % difference.

**Parts:**

1. **A matcher** beside `toBeAccessible` in `e2e-tests/fixtures.ts`. It fails when:
   - an element, a hidden tooltip included, reaches outside the content column or its card;
   - the focus ring of a control is cut by a clipping ancestor or by the edge of the screen.

   Content inside a real scroll area (the votes tables) is allowed to be wider than the area. The failure message names the element and by how many pixels it sticks out.
2. **One spec** that runs the matcher on each page and status: start, the wizard steps, Organizer (Draft, Voting, Voting with "Add dates" open, Confirmed), opponent (Voting, Confirmed), join (name entry, vote, Confirmed). One run uses a long team name. It loads a page once per language and resizes it, without an axe scan or a screenshot per width.
3. **One test for the pinned "Set all" bar:** scroll until a date row is under the bar, then check that the topmost element at points across the bar belongs to the bar.
4. **Guidelines:** `docs/ux-guidelines.md` and the `ux-reviewer` agent name 320 px as the smallest width, and add "Tab through the page" and "scroll halfway" to the review. The specs that say "from 360 px" (`ui-conventions`, `join-page`) say 320 px, through an OpenSpec change.

**Widths and languages (proposal, four checks per page state):**

| Width | Language | Stands for |
|---|---|---|
| 320 px | German and English | phones: the tightest width, so the first to overflow |
| 640 px | German | tablet layout at its tightest (check that the generator shows its three columns here) |
| 1280 px | German | desktop: the content column stops growing at 46rem, so wider screens get the same column |

English stays at 320 px because German is not always the worst case: ticket 04 shows in English only. French and Italian use the English text.

**Order:** Build the matcher first and see it fail on tickets 02, 03, 04 and 05, and the bar test fail on ticket 01. Fix those tickets on the same branch, because the new spec stays red until then.

**Blocked by:** htmx 4 on `main` (`.scratch/htmx-4/`, decided with the user, 2026-12-26). Its ticket 02 changes the "Set all" bar.

- [x] The matcher fails on the state before each of the fixes for tickets 02, 03, 04 and 05, and with the clip moved back to `main` (the focus ring bug).
- [x] The spec covers every page and status listed above and passes.
- [x] The bar test fails before the fix for ticket 01 and passes after it.
- [x] The sideways-scroll assertions that the matcher replaces are removed.
- [x] The guidelines, the `ux-reviewer` agent and the specs name 320 px.
- [x] The e2e run time before and after is noted in the comments.

## Comments

- 2026-12-26: the matcher is `toFitTheLayout` (`e2e-tests/layout-problems.ts`), the spec `e2e-tests/layout.e2e.ts`. It failed on tickets 02 to 05 (messages in their comments), the bar test on 01. With the clip moved back to `main` it named 12 cut focus rings on the Organizer page at 390 px.
- 640 px is right for the tablet width: the generator shows its three columns there. The long team name failed at 640 px too.
- The bar test compares pictures with the dates visible and hidden, not the topmost element as planned: a date behind the label is visible although the bar is topmost there.
- The check found more than the tickets, all fixed on this branch at 320 px: the header "Hallenbelegungslimit" ran out of the page, "Kein Limit" was cut in its select, the English time "hh:mm am" was cut by 23 px in its field, and the label "Vorgeschlagenes Datum & Uhrzeit" ran under the calendar icon. The UX review found one more: the language select dropped off the logo's row.
- `phoneSmall` in `viewports.ts` is 320 px now; the header test covers a development and a release version there.
- A chip test opens every popup of both captain pages at 320 px in German.
- Not covered: enlarged text on most pages, form errors, open pickers, overlaps between two elements.
- Known and older than this branch: when the "Vorgeschlagenes Datum & Uhrzeit" field has the focus at 320 px, its top border runs through the end of the small label.

Removed sideways-scroll assertions and what covers them now:

| Removed from | Covered by |
|---|---|
| `responsive.e2e.ts`: "Edit page has no horizontal overflow" (4 tests, with an axe scan each) | `layout.e2e.ts`, Organizer Voting; the axe scans in `viewport-smoke.e2e.ts` at the same four widths |
| `responsive.e2e.ts`: phone layout, vote-dot count, invitation row | `layout.e2e.ts`, Organizer Voting |
| `responsive.e2e.ts`: German clash chip on the opponent page | `layout.e2e.ts`, Opponent Voting and the chip popups |
| `responsive.e2e.ts`: German all-clear chip beside "not checked"; enlarged header text | `toFitTheLayout` in the same test |
| `responsive.e2e.ts`: left edge of start and Organizer page; version in the header | `layout.e2e.ts`, start page and Organizer Voting; `expectHeaderRow` for the release version |
| `organizer-page.e2e.ts` (Draft, Voting, Confirmed), `organizer-add-dates.e2e.ts`, `organizer-workflow-guidance.e2e.ts`, `proposed-date-generator.e2e.ts` | `layout.e2e.ts`, Organizer Draft, Voting with "Add dates" open, Confirmed |
| `organizer-votes-and-players.e2e.ts`: votes tables on a phone | `toFitTheLayout` in the same test |
| `opponent-captain.e2e.ts`: look of the page | `layout.e2e.ts`, Opponent Captain Voting |
| `scraping-flow.e2e.ts`: matches on a phone | `layout.e2e.ts`, wizard |

The German test "Select stays on the teams' line" moved from 360 to 390 px: at 320 px Select takes a line of its own, which the layout check accepts.

- 2026-12-26, one container run each, same machine: `main` 288 tests in 50.4 s, this branch (tickets 01 to 07) 296 tests in 1.1 min. `npm run verify` is green.
