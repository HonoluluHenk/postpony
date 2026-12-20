# 21: Cross-page cleanup

**What to build:** The user's decision "make one cleanup ticket and start it". The open points ticket 20's ux-reviewer found on pages outside the Organizer page (see ticket 20's `## Comments`), fixed in one pass, in this order.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Join page, match-finding wizard steps and error page: the header `h1` is not repeated as a content `h2`. Exactly one `h1`, no skipped heading levels; a content heading that carries information the `h1` lacks is folded into the `h1`.
- [ ] German UI: the wizard's matches page shows German weekday abbreviations (the existing locale weekday labels or the shared date formatting), not English.
- [ ] Vote page: one filled button per view. The three "Set all" buttons are secondary (bordered) unless one is the view's primary action.
- [ ] Opponent Captain page: "How it works" and the status chip are not rendered as cards (page sections separated by headings and space, cards only around repeated items); same treatment as the Organizer page. Layout otherwise unchanged.
- [ ] Join page: the "Continue" button is left-aligned under its form (one left edge).
- [ ] Unit/e2e specs that asserted the old headings/copy are updated (by role and name); each item has an assertion where cheap. Only the affected baselines are regenerated and looked at. ux-reviewer run on the touched pages.
