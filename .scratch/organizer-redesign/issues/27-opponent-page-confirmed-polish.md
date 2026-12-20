# 27: Opponent page polish in Confirmed

**What to build:** The user's decision "fix all of these on the Opponent Captain page". The open points the ux-reviewer left on the Opponent Captain page in tickets 19, 20 and 21 (see their `## Comments`), fixed in one pass. Each fix reuses the Organizer page's pattern (styles, tokens, helpers) instead of copying it. Draft and Voting stay unchanged.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Confirmed: the confirmed-date `h1` has the same visual weight as the Organizer page's head `h1` (same styles/tokens), clearly bigger than the page's `h2`s.
- [ ] Phones: the date rows keep the year (same date format as the Organizer page's rows).
- [ ] Confirmed: the confirmed date is marked in the date list the way the Organizer page's Confirmed history marks it (shared code, not a copy).
- [ ] Confirmed: "How it works" gets the Organizer page's Confirmed treatment (hidden, or Confirmed-appropriate steps, whichever the Organizer page does); it no longer lists the Voting tasks.
- [ ] Confirmed: the schedule refresh is neither offered nor run; the server handler refuses it in Confirmed without changing the Postponement.
- [ ] Unit/handler specs for each item; e2e on the Confirmed Opponent page asserting what the user sees (by role/name); axe passes. Only affected baselines regenerated and looked at; ux-reviewer run on the Opponent page (Voting and Confirmed, 1280 and 390 px).

## Comments
