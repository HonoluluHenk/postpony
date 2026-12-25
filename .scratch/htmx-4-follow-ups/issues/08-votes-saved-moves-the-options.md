# 08: "Votes saved" is seen where the Participant votes and moves nothing

Status: needs-triage

**What to build:** After a Vote the Participant sees "Votes saved" without scrolling, and the vote options stay where they are. Today the message fails twice:

- The first "Votes saved" after a page load appears above the options and moves them down by 40 px. A second tap made right then can hit the wrong place.
- On a scrolled page the message is above the visible part, so a Participant who votes on a later date does not see it.

**Seen on:** Vote page, UX review of `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md`, 2026-12-26. It existed before that ticket.

**Cause (from the code):** `VoteRegion` (`src/routes/join/vote.tsx`) renders the message as the first element of the region, and only after a save. A page without a save keeps no room for it.

**Decide first (maintainer):** where the message goes. None of these is tested:

- In the pinned "Set all" bar, which stays in view while the Participant scrolls. The bar must still fit at 320 px in German.
- In a small bar at the bottom of the screen that covers no option.
- In its present place with room kept for it. This stops the shift, but on a scrolled page the message stays out of sight.

**Blocked by:** None. Related: `06-webkit-tap-misses-after-refused-vote.md` has the same kind of shift, from the error message. One place for both messages may solve both. `.scratch/small-ui-bugs/issues/01-rows-show-through-set-all-bar.md` changes the pinned bar.

- [ ] The first save after a page load moves no vote option, at 390 and 1280 px.
- [ ] After a Vote on the last of many dates, "Votes saved" is visible without scrolling.
- [ ] A screen reader announces "Votes saved" after every save, the second and later ones included.
- [ ] Without JavaScript the returned page still shows "Votes saved".
- [ ] The `ux-reviewer` agent has reviewed the vote view.

## Comments
