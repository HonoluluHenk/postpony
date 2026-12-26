# 08: "Votes saved" is seen where the Participant votes and moves nothing

Status: done

**What to build:** After a Vote the Participant sees "Votes saved" without scrolling, and the vote options stay where they are. Today the message fails twice:

- The first "Votes saved" after a page load appears above the options and moves them down by 40 px. A second tap made right then can hit the wrong place.
- On a scrolled page the message is above the visible part, so a Participant who votes on a later date does not see it.

**Seen on:** Vote page, UX review of `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md`, 2026-12-26. It existed before that ticket.

**Cause (from the code):** `VoteRegion` (`src/routes/join/vote.tsx`) renders the message as the first element of the region, and only after a save. A page without a save keeps no room for it.

**Decided by the maintainer on 2026-12-26:** "Votes saved" shows in a small bar at the bottom of the screen. It takes no space in the page, stays in view while the Participant scrolls, and hides no control that has focus. Rejected: the pinned "Set all" bar (too little space in German at 320 px), and room kept at the present place (still out of sight on a scrolled page).

**Blocked by:** None. Related: `06-webkit-tap-misses-after-refused-vote.md` has the same kind of shift, from the error message. One place for both messages may solve both. `.scratch/small-ui-bugs/issues/01-rows-show-through-set-all-bar.md` changes the pinned bar.

- [x] The first save after a page load moves no vote option, at 390 and 1280 px.
- [x] After a Vote on the last of many dates, "Votes saved" is visible without scrolling.
- [x] The bar hides no vote option that has focus, and the last date can be scrolled clear of it, at 320 px in German too.
- [ ] A screen reader announces "Votes saved" after every save, the second and later ones included.
- [x] Without JavaScript the returned page still shows "Votes saved".
- [x] The `ux-reviewer` agent has reviewed the vote view.

## Comments

- Place decided by the maintainer on 2026-12-26.
- Left to the implementer and the UX review: whether the bar goes away by itself. If it does, it stays long enough to be read, and the announcement does not depend on it.
- 2026-12-26, implemented. The bar is `#vote-status` (`VotePage` in `src/routes/join/vote.tsx`, `.vote-status` in `schedule.css`, `initVoteStatus` in `ui.js`). After the UX review the message goes away after 5 seconds.
- The open box: no real screen reader was used. Tests prove what an announcement needs: the status is in the page before the first save, stays the same element, and its text goes from empty to "Votes saved" on every save.
- For ticket 04: a save empties the bar when it starts (`htmx:before:request` of `#vote-form` and `#set-all-form`), so "Votes saved" is already gone when that save fails. Only an e2e test for it is missing. A failed save leaves the bar empty.
- For ticket 09: the bar's `role="status"` element must stay in the page, so change only its content or add a sibling. An indicator inside it would be announced; hide it from screen readers or put it beside the status. `replaceChildren()` at the start of a save and the answer's `innerHTML` partial both remove whatever is inside. `placeVoteStatus` keeps the bar off the control in use; it runs on focus, scroll and swap, not when a save starts, so call it when the indicator appears.
- No `scroll-padding` for the bar: Chromium then scrolls the page by some 300 px on a tap near the bottom edge (measured).
