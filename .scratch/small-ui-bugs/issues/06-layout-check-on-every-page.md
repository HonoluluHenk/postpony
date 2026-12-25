# 06: One layout check on every page, from 320 px

Status: needs-triage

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

**Blocked by:** None. `.scratch/htmx-4/issues/02-set-all-as-its-own-form.md` changes the "Set all" bar: check which one goes first.

- [ ] The matcher fails on the state before each of the fixes for tickets 02, 03, 04 and 05, and with the clip moved back to `main` (the focus ring bug).
- [ ] The spec covers every page and status listed above and passes.
- [ ] The bar test fails before the fix for ticket 01 and passes after it.
- [ ] The sideways-scroll assertions that the matcher replaces are removed.
- [ ] The guidelines, the `ux-reviewer` agent and the specs name 320 px.
- [ ] The e2e run time before and after is noted in the comments.

## Comments
