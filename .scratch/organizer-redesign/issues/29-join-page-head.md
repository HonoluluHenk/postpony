# 29: Join page head

**What to build:** A follow-up of ticket 26 (see its `## Comments`, ux-reviewer open points on the Confirmed view and the pick/add player view). The user accepted both proposals. (1) Confirmed view: the confirmed date is the `h1` (same format as the Organizer and Opponent heads), the match name on the line beneath, and the chip is dropped; this follows the Head pattern in `docs/ux-guidelines.md` and reuses the Organizer/Opponent head (`EditHead`, `OpponentHead`, `.edit-head`) instead of copying it. The tab title and the boosted out-of-band title stay consistent (`joinTitle`, `SiteTitle`). (2) Pick/add player view: the Organizer head's meta line (original date, status) sits under the `h1` (the match name), so the Participant sees the page is about postponing that match; it reuses the Organizer's component. Exactly one `h1` per view, no repeated title.

**Blocked by:** None

**Status:** done

- [x] Confirmed view: the `h1` is the confirmed date in the Organizer/Opponent head format, the match name is on the line beneath, no chip; the head is the shared Organizer/Opponent head code, not a copy.
- [x] Pick/add player view: under the `h1` (the match name) the Organizer head's meta line shows the original date and the status, through the Organizer's component.
- [x] Both views: exactly one `h1`, no content heading or line repeats the title; the tab title and the boosted response's `<title>` and out-of-band `#site-title` stay consistent with the page.
- [x] Unit specs per view, initial and partial render.
- [x] e2e and Page Objects that found the old `h1` are updated; e2e asserts what the user sees (by role/name) in both views; axe passes.
- [x] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (both views, 1280 and 390 px).

## Comments

2026-12-20 (implementation):
- **Shared head:** `src/routes/partials/match-head.tsx` holds `HeadTitle` (match-up `h1`; in Confirmed the confirmed date `h1` via `datePartsLine` plus the `.edit-head-matchup` line), `HeadMeta` (original date, status chip, reopen count; the status is optional) and `confirmedDate` (moved from the Opponent page). `EditHead` and `OpponentHead` now render through them (same markup as before, Organizer/Opponent tests unchanged). The join head (`JoinHead`, `joinLayout` in `join/join.tsx`) uses them and passes `HEADING_IN_CONTENT`, so the header keeps an empty `#site-title` slot (re-sent out of band on boosted responses), the tab title stays `joinTitle` (the match).
- **Confirmed:** the confirmed date is the `h1`, the match-up beneath, a meta line with "Originally <date>" and the reopen count (the Organizer's Confirmed meta line, without the status chip as decided). The "Confirmed date: …" chip and the reopen chip are gone; the unused key `confirmed_date_label` was deleted. `docs/ux-guidelines.md` (Head, chip rule) notes the status-chip exception.
- **Pick/add:** match-up `h1`, then original date and "Status: Voting". The vote view is unchanged (header `h1`), as the decision only named the two views.
- **ux-reviewer fixes:** `.edit-head-meta` sets the Organizer body size itself (it was 14 px off the `.organizer-page` surface); the Confirmed calendar export is now the filled button and sits on the left edge (`no-margin`), as the guidelines ask (also ticket 26's open point).
- **Tests:** `join-handlers.spec.ts` "page head" (pick/add initial, error re-render, boosted; Confirmed initial and boosted; vote view unchanged); `vote-view.spec.tsx` updated; e2e `join and vote steps name the match…` (original date, status, one heading) and the happy path's Confirmed view (date `h1`, one heading, match-up, "Originally", no status, tab title, one filled button, axe). Baseline regenerated: `join` only (looked at: meta line under the `h1`).
- **verify:** green (lint, 1339 unit tests, coverage 99.16/96.66/99.4/99.58, build, 177 e2e).
- **Open points (ux-reviewer, need a decision or were there before):**
  - Vote view still has its `h1` in the site header without the meta line, so from pick/add to vote the title moves and the date/status disappear. Use `joinLayout` there too?
  - The join head has no `.organizer-page` surface (16 px top padding), so it sits a little higher than the Organizer head (the Opponent page has the same).
  - Older: "Not in the list?" fails the removal test; "Please select your name…" uses "please"; in the register error state beer.css radios expose the icon ligature in their name ("radio_button_unchecked …"), to check with a screen reader; original match time shows "12:00 AM" from the fixtures (as on the Organizer page).
