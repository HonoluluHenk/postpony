# 26: Join page title names the match

**What to build:** A follow-up of ticket 21 (see its `## Comments`, ux-reviewer open point "Join page: the `h1` never names the match"). The user's decision: the join page's title, the header `h1` and the browser tab title, names the match, so a Participant opening an invitation link sees which match it is about. Same format as the Organizer and Opponent pages name the match ("Home vs Guest"). Every join view: pick/add player, vote, Confirmed view; boosted navigation re-sends it out of band (`SiteTitle` in `src/routes/layouts/main.tsx`). Exactly one `h1`, the "one page title" rule of ticket 21 stays.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Pick/add player, vote and Confirmed views: header `h1` and `<title>` read "Home vs Guest" (the shared match-up format); exactly one `h1`, no content heading repeats it.
- [ ] A boosted (partial) join response re-sends the match title (`<title>` and the out-of-band `#site-title`).
- [ ] Unit specs for the title in every view and in the partial response.
- [ ] e2e and Page Objects that looked the `h1` up by its old name are updated; one e2e asserts the `h1` names the match; axe passes.
- [ ] Only the affected baselines (join) are regenerated and looked at; the ux-reviewer has checked the join page.

## Comments
