# 26: Join page title names the match

**What to build:** A follow-up of ticket 21 (see its `## Comments`, ux-reviewer open point "Join page: the `h1` never names the match"). The user's decision: the join page's title, the header `h1` and the browser tab title, names the match, so a Participant opening an invitation link sees which match it is about. Same format as the Organizer and Opponent pages name the match ("Home vs Guest"). Every join view: pick/add player, vote, Confirmed view; boosted navigation re-sends it out of band (`SiteTitle` in `src/routes/layouts/main.tsx`). Exactly one `h1`, the "one page title" rule of ticket 21 stays.

**Blocked by:** None

**Status:** done

- [x] Pick/add player, vote and Confirmed views: header `h1` and `<title>` read "Home vs Guest" (the shared match-up format); exactly one `h1`, no content heading repeats it.
- [x] A boosted (partial) join response re-sends the match title (`<title>` and the out-of-band `#site-title`).
- [x] Unit specs for the title in every view and in the partial response.
- [x] e2e and Page Objects that looked the `h1` up by its old name are updated; one e2e asserts the `h1` names the match; axe passes.
- [x] Only the affected baselines (join) are regenerated and looked at; the ux-reviewer has checked the join page.

## Comments

2026-12-20 (implementation):
- **Title:** `joinTitle(session)` in `join-utils.ts` (`matchUpLine`, "Home vs Guest", like the Organizer head) is the `title` of `JoinPage`, `VotePage` and `ConfirmedInfoPage` (now a required prop, the translated fallbacks are gone). `pageLayout` uses it as header `h1` and `<title>`, and `PartialLayout` re-sends both on boosted navigation, so no new markup. The tab title is the match alone (no step name, no "PostPony"). The unused keys `join_title` and `confirmed_date_title` were deleted. `vote_title` stays as the vote form's accessible name.
- **Tests:** a new `page title names the match` block in `join-handlers.spec.ts` covers pick/add, the register error re-render, vote, Confirmed and the boosted partial (one `h1`, no content heading repeats it). Old assertions in `vote-view.spec.tsx` were updated; the clash spec's "no `vs `" check is now scoped to `<main>`. e2e: `JoinPage.heading` is now any `h1`. The register step is recognised by the name field and the Confirmed view by its "Voting is closed" line (`confirmedInfo`, which replaces `confirmedHeading`). `join and vote steps name the match and are accessible` asserts the `h1` and the tab title on both steps, plus axe. Baseline regenerated: `join` (only the `h1` text changed). arc42 §5 has the change.
- **verify:** lint, unit tests (coverage 99.2/96.6/99.4/99.6), build and e2e ran. 172 tests passed and 3 timed out (axe or `waitForResponse` after 30 s, during parallel runs, in tests this ticket does not touch: opponent sort, workflow guidance mobile, editing rank sort). Run again on their own, all 3 pass.
- **ux-reviewer** (pick, vote, Confirmed; 390/1280; en/de): one `h1` everywhere, the tab title matches, the partial re-sends both, Slop Cop 0, no blockers. Open points, each needing a product decision:
  - **Confirmed view:** `docs/ux-guidelines.md` (Head pattern) wants the confirmed date as the `h1` with the match-up beneath, as on the Organizer and Opponent pages. The user decided the match-up `h1` for every join view, so I kept the decision. The result now shows only in body text and the small chip, which makes the existing chip point worse. Proposal: in Confirmed, the confirmed date as the `h1` (`datePartsLine`), the match-up line beneath, `<title>` stays the match, and the chip is dropped.
  - **Pick/add view:** apart from the match name, nothing says this is about moving a match. Proposal: the Organizer head's meta line (original date, status chip) under the `h1` in every join view.
  - Older points, not caused by this ticket: the Confirmed export link is outlined, but it is the view's one primary action; on the vote page the `h1` and the `h2` "Your availability" look alike; "Not in the list?" fails the removal test; the pick legend could name the team.

