# 29: Join page head

**What to build:** A follow-up of ticket 26 (see its `## Comments`, ux-reviewer open points on the Confirmed view and the pick/add player view). The user accepted both proposals. (1) Confirmed view: the confirmed date is the `h1` (same format as the Organizer and Opponent heads), the match name on the line beneath, and the chip is dropped; this follows the Head pattern in `docs/ux-guidelines.md` and reuses the Organizer/Opponent head (`EditHead`, `OpponentHead`, `.edit-head`) instead of copying it. The tab title and the boosted out-of-band title stay consistent (`joinTitle`, `SiteTitle`). (2) Pick/add player view: the Organizer head's meta line (original date, status) sits under the `h1` (the match name), so the Participant sees the page is about postponing that match; it reuses the Organizer's component. Exactly one `h1` per view, no repeated title.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Confirmed view: the `h1` is the confirmed date in the Organizer/Opponent head format, the match name is on the line beneath, no chip; the head is the shared Organizer/Opponent head code, not a copy.
- [ ] Pick/add player view: under the `h1` (the match name) the Organizer head's meta line shows the original date and the status, through the Organizer's component.
- [ ] Both views: exactly one `h1`, no content heading or line repeats the title; the tab title and the boosted response's `<title>` and out-of-band `#site-title` stay consistent with the page.
- [ ] Unit specs per view, initial and partial render.
- [ ] e2e and Page Objects that found the old `h1` are updated; e2e asserts what the user sees (by role/name) in both views; axe passes.
- [ ] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (both views, 1280 and 390 px).
