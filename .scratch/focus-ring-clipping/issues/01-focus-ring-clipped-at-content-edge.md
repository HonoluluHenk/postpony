# 01: Show the whole focus ring at the content edge

Status: done

**What to build:** No control's focus ring is cut at the content edge, on any page. Today `main.responsive { overflow-x: clip }` (`src/public/assets/css/style.css`) clips at the exact edge of the content column. A button's ring reaches 6 px outside the button, so a control at that edge loses one side of its ring.

**The fix:** Move the clip from `main` to `.container`, and set `main.responsive` to `overflow-x: visible`. `.container` holds the 20 px gutter, so the ring has room, and overflow still cannot make the page scroll sideways.

**Seen on:** "Refresh schedule check" on the Organizer page at 390 px and on the opponent page at 390 px and 1280 px (UX review of `schedule-check-times`, 2026-12-22). Other controls at that edge on the Organizer, opponent and vote pages are affected too, some of them on the right side.

**Blocked by:** None.

- [x] An e2e test focuses "Refresh schedule check" by keyboard on both captain pages at 390 px and 1280 px, and sees the ring's pixels beside the button. It fails without the fix.
- [x] No page scrolls horizontally, and the sticky vote bar still sticks (the reasons for the clip).
- [x] The ring is complete in Firefox and WebKit too (one manual check: CI runs Chromium only).
- [x] The docs that describe the clip on `main` name the new place.

**Out of scope:** Rings cut by other boxes, such as cards and scroll areas.

## Comments

- The clipping is older than `schedule-check-times`; the user moved it out of that change on 2026-12-22.
- 2026-12-25, measured before the fix: `overflow-clip-margin` on `main` does not work. With `overflow-x: clip` alone, Chromium 153 ignores it, and WebKit 26.6 does not support the property. Only Firefox 155 shows the ring.
- 2026-12-25, decided with the user: keep a clip on `.container` instead of removing it, as a safety net against future overflow.
- 2026-12-25, done: the ring is complete in Chromium, Firefox and WebKit at 390 and 1280 px on both captain pages. The UX review found five older bugs; they are in `.scratch/small-ui-bugs/issues/`.
