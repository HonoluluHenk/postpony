# 19: Opponent page leads with the confirmed date

**What to build:** The user's decision after ticket 18. On a Confirmed Postponement the Opponent Captain page leads with the result, as the Organizer page does in Confirmed (ticket 10): the confirmed date is the page `h1`, the match-up the line beneath. The rest of the Opponent page layout stays (its full redesign is a later phase).

**Blocked by:** None

**Status:** done

- [x] On a Confirmed Postponement the Opponent Captain page shows the confirmed date as its `h1`, in the Organizer's head format (`datePartsLine`), with the match-up on the line beneath. Reuses the Organizer's head pattern/styles where they fit.
- [x] Voting and Draft Opponent pages unchanged; the rest of the Confirmed Opponent page unchanged.
- [x] Exactly one `h1`, no skipped heading levels; axe passes.
- [x] Component spec for the Confirmed branch (and its fallback).
- [x] E2E: the Opponent page in Confirmed shows the confirmed date as the h1 (by role/name). Only the affected baselines are regenerated.

## Comments

2026-12-20 (implementation):
- **Head:** `OpponentHead` (`opponent.tsx`) renders `header#opponent-head.edit-head.opponent-head` at the top of the page in Confirmed: `datePartsLine` of the confirmed date as the `h1`, `matchUpLine` beneath (reuses the Organizer's `.edit-head`/`.edit-head-matchup` styles). The page then passes `HEADING_IN_CONTENT`, so the site header has no `h1`. Outside Confirmed (or with the confirmed date missing) the header `h1` stays the opponent team name and `#opponent-head` is an empty hidden slot. Only new CSS: `.opponent-head { margin-block-end: var(--space-4) }` (the page has no grid gap).
- **Stale head (ux-reviewer must-fix, fixed):** opponent partials (sort, refresh, roster) re-send `#site-title` (now exported `SiteTitle`) and `#opponent-head` out of band, so a confirm or reopen by the Organizer in another tab never leaves a head that contradicts the status after the next swap.
- **Tests:** component specs (Confirmed h1 + match-up, Voting h1, missing-date fallback), handler specs (partial OOB head in Confirmed and Voting), e2e `opponent-captain.e2e.ts` "leads with the confirmed date as the page heading once confirmed" (one h1 by role/name, match-up visible, axe). No baseline covers the Opponent page, so none were regenerated. arc42 05/08 updated.
- **ux-reviewer, left open (outside this ticket's "rest unchanged"):**
  - The status chip stays in its own card below "How it works" instead of a meta line under the head (Organizer pattern).
  - The date `h1` barely outsizes the page's `h2`s (21/28 px; the Organizer's smaller `h2` scale doesn't apply here) and the card dates.
  - For the Opponent redesign: phone rows drop the year while the `h1` has it; the confirmed date isn't marked in the list and other dates aren't in a disclosure; "How it works" still lists Voting tasks in Confirmed; Refresh/Sort still offered; tally as text not vote dots; page full width on desktop (not the 46rem column); no bookmark line.
