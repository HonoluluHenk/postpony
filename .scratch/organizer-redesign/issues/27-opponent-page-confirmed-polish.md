# 27: Opponent page polish in Confirmed

**What to build:** The user's decision "fix all of these on the Opponent Captain page". The open points the ux-reviewer left on the Opponent Captain page in tickets 19, 20 and 21 (see their `## Comments`), fixed in one pass. Each fix reuses the Organizer page's pattern (styles, tokens, helpers) instead of copying it. Draft and Voting stay unchanged.

**Blocked by:** None

**Status:** done

- [x] Confirmed: the confirmed-date `h1` has the same visual weight as the Organizer page's head `h1` (same styles/tokens), clearly bigger than the page's `h2`s.
- [x] Phones: the date rows keep the year (same date format as the Organizer page's rows).
- [x] Confirmed: the confirmed date is marked in the date list the way the Organizer page's Confirmed history marks it (shared code, not a copy).
- [x] Confirmed: "How it works" gets the Organizer page's Confirmed treatment (hidden, or Confirmed-appropriate steps, whichever the Organizer page does); it no longer lists the Voting tasks.
- [x] Confirmed: the schedule refresh is neither offered nor run; the server handler refuses it in Confirmed without changing the Postponement.
- [x] Unit/handler specs for each item; e2e on the Confirmed Opponent page asserting what the user sees (by role/name); axe passes. Only affected baselines regenerated and looked at; ux-reviewer run on the Opponent page (Voting and Confirmed, 1280 and 390 px).

## Comments

2026-12-20 (implementation):
- **h1 weight:** the Organizer and Opponent h1 were already the same (32/24 px, `--h1-size`); the Opponent's h2s were the full `--h2-size` (28/21 px) against the Organizer's `.edit-section` 18 px. In Confirmed the roster section and the history take `.edit-section` and `#opponent-view` takes the Organizer's `.edit-grid` gap (`.opponent-grid` zeroes the blocks' own margins so only the gap spaces them). Voting keeps its h2 sizes, as asked; the same imbalance exists there (header h1 "Thun" vs 28 px h2s).
- **Year on phones:** the date cell now uses the Organizer's `dateParts` (same output as before), and the media rule that hid `.date-year` below 993 px is gone (the Organizer override with it). Applies in Voting too; that is what the item asks.
- **Confirmed date in the list:** the Organizer's Confirmed history doesn't mark the date, it takes it out (it is the h1) and puts the others in a closed "Other proposed dates" `<details>`, by date, no sort. The Opponent page now does the same through the shared `ConfirmedHistory` (`src/routes/partials/confirmed-history.tsx`, the Organizer's history refactored onto it). As a result the sort control is gone in Confirmed too (the Organizer history has none). ux-reviewer must-fix: the confirmed date's team tally left with its row, so `OpponentHead` shows it under the match-up (tally text, as in the rows).
- **"How it works":** on a full load the Opponent page already showed the closed confirmed note in Confirmed, not the Voting steps. The Organizer keeps its five steps closed in Confirmed (user decision, ticket 18), so "Confirmed-appropriate steps" was already the Opponent's state. Real gap fixed: partials didn't re-send it, so a tab opened while voting kept the steps after a confirm. `OpponentWorkflowInstructions` is now re-sent out of band by every opponent partial, like the head (ui.js re-applies the stored open/closed choice after swaps).
- **Re-check:** not rendered in Confirmed; `POST /opponent/:id/refresh-clashes` calls `requireChangesOpen` before scraping, so it answers 409 (`opponent_confirmed_changes_closed`) and saves nothing.
- **Tests:** component specs (history/only-date/Voting list, roster section class, head tally, no re-check), handler specs (409 without scraping; OOB "How it works" in Confirmed and Voting), e2e "shows the confirmed result as the Organizer page does" (h1/h2 sizes equal to the Organizer page's, history closed then opened, no re-check/sort, head tally, year at 390, axe at 1280 and 390) and "replaces the Voting steps in a stale tab once the Organizer confirms". No baseline covers the Opponent page; Organizer baselines unchanged (verify green), so none were regenerated. arc42 05/06/08 updated.
- **ux-reviewer** (Voting and Confirmed, 1280/390, en/de): fixed the missing tally. Left open:
  - The clean chip ("No other games") on history rows: an all-clear claim, stale in Confirmed. It is the Opponent page's designed clean chip (ADR-0026) in every status; dropping it is a separate call.
  - The Opponent page lacks the Organizer's page surface (`.organizer-page`: condensed tabular numerals, md body size, head offset). Sharing it would change Voting.
  - In Confirmed the read-only roster is the biggest block; the Organizer has no roster in Confirmed (only the closed "Votes by player"). Scope call.
  - Question: drop "How it works" in Confirmed on both pages (the note fails the removal test)?
  - New, outside scope: no filled button in Confirmed (no calendar export here); the confirmed date's venue appears nowhere now; Voting h1 is the team name, barely above the h2s.
