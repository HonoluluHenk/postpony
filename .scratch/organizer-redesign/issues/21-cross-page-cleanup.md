# 21: Cross-page cleanup

**What to build:** The user's decision "make one cleanup ticket and start it". The open points ticket 20's ux-reviewer found on pages outside the Organizer page (see ticket 20's `## Comments`), fixed in one pass, in this order.

**Blocked by:** None

**Status:** done

- [x] Join page, match-finding wizard steps and error page: the header `h1` is not repeated as a content `h2`. Exactly one `h1`, no skipped heading levels; a content heading that carries information the `h1` lacks is folded into the `h1`.
- [x] German UI: the wizard's matches page shows German weekday abbreviations (the existing locale weekday labels or the shared date formatting), not English.
- [x] Vote page: one filled button per view. The three "Set all" buttons are secondary (bordered) unless one is the view's primary action.
- [x] Opponent Captain page: "How it works" and the status chip are not rendered as cards (page sections separated by headings and space, cards only around repeated items); same treatment as the Organizer page. Layout otherwise unchanged.
- [x] Join page: the "Continue" button is left-aligned under its form (one left edge).
- [x] Unit/e2e specs that asserted the old headings/copy are updated (by role and name); each item has an assertion where cheap. Only the affected baselines are regenerated and looked at. ux-reviewer run on the touched pages.

## Comments

2026-12-20 (implementation):
- **One page title:** the content `h2`s that repeated the header `h1` are gone on the join page, the four wizard steps, the step-error view, the error page and the join route's confirmed view (`confirmed-info.tsx`, same repeat, not in the list). The matches table lost its caption (it repeated the `h1` too). The leagues step had `h1` "Find your match (click-tt.ch)" over `h2` "Choose your league": folded, its `h1`/tab title is now "Choose your league" (consistent with the other steps). The step-error view keeps "Find your match (click-tt.ch)". Wizard `section`s became `div`s (no heading left); their card styling is unchanged. The error page's card held only the `h2` and the button, so it went with the `h2` (button under the alert, `mt-4`).
- **Focus:** boosted navigation used to focus the content's first `h2`; with none left, `ui.js` now focuses the header `h1#site-title`, else the content's first heading.
- **Weekdays:** the matches page derives the weekday from the date with `weekdayLabel()` (new one-liner in `temporal-utils.ts`, wrapping `weekdayLabels`) instead of showing click-tt's "Sat.". The posted `day` field was unused by `match-post.ts` and is removed (hidden input and schema).
- **Set all:** the three buttons are `button border`. The vote view now has no filled button with JS on (auto-save; the `<noscript>` Save stays filled).
- **Opponent page:** `.side-block` is spacing only (no border/fill/radius/shadow), so "How it works" and the status chip are unboxed on every page; the Organizer-only override is gone and its summary size applies everywhere. Organizer baselines are pixel-identical.
- **Join:** "Continue" is `no-margin` in a plain wrapper, starting on the field's left edge.
- **Tests:** specs assert the single `h1` by name and no `h2`/caption; German matches spec (Do/Di); Set all bordered; e2e: one heading on join/leagues/error, Continue x = field x, Opponent blocks without border/fill and the chip on main's left x. Baselines regenerated and looked at: join, scrape-leagues.
- **ux-reviewer, fixed:** status chip inset 8 px by BeerCSS's chip margin once unboxed; the "How it works" tip started left of the steps; error page button 8 px under the alert.
- **Open points (ux-reviewer, older than this ticket):**
  - Matches page: a filled "Select" on every row (14 filled buttons; rows should use text buttons).
  - Vote page: "Vote summary" `h3` repeated as table caption; intro, bullets and the long hint fail the removal test; Set all wraps to two rows at 390; "Not you?" right-aligned.
  - Opponent page: "How it works" opens in Voting (Organizer: Draft only); status chip after "How it works", not in a head; Voting `h1` is just the team name; roster rows indented.
  - Join page: the `h1` never names the match; radios touch the fieldset border.
  - Participant confirmed page: export button inset and touching the chip; the confirmed date is a small chip, not the page's biggest thing.
  - Wizard: "Back" right-aligned (on leagues it links to the page itself); the context line and list items start on different edges.
  - Organizer generator: "From" defaults after "To" (12/20/2026 vs 09/26/2026).
