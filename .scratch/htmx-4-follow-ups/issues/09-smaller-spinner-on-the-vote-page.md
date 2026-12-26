# 09: A small loading indicator while a Vote saves

Status: done

**What to build:** While a Vote or "Set all" saves, the vote page shows a small indicator that covers no vote option and does not fade the page. Every other page and every other action keep the present spinner.

**Why:** Since `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md` the vote options stay usable while a save runs. The spinner still looks as if the page were locked: it fades the whole page, and its card covers two labels at 390 px (UX review, 2026-12-26).

**Decided by the maintainer on 2026-12-26:** a smaller indicator on the vote page.

**Where it is today:** One element, `#global-spinner`, in `src/routes/layouts/main.tsx`, styled in `src/public/assets/css/style.css`. `initRequestSpinner` (`src/public/assets/js/ui.js`) shows it for every htmx request.

**Proposal for the place:** the bar at the bottom of the screen that `08-votes-saved-moves-the-options.md` adds. It first shows that the save runs, then "Votes saved".

**Blocked by:** `08-votes-saved-moves-the-options.md`

- [ ] While a Vote or "Set all" saves, the page is not faded and the indicator covers no vote option that is in use, at 320, 390 and 1280 px.
- [x] The indicator moves nothing in the page when it comes and goes.
- [x] It goes away however the save ends: saved, refused, connection lost, timeout. When a newer choice replaces a running save, it stays until the newer one ends.
- [x] A link followed from the vote page, and every action on other pages, show the present spinner.
- [x] It follows the reduced-motion rule of the present spinner.
- [x] The existing vote tests pass. A test may change only where it looks for the old spinner during a save.
- [x] The `ux-reviewer` agent has reviewed the vote view during a slow save.

## Comments

- Known from ticket 03 of the migration: when an older answer arrives while a newer choice waits, the spinner goes off for about 240 ms. Accepted there. Check that it does not flicker in the new form.
- 2026-12-26, implemented. The indicator is `#vote-saving` ("Saving…" / "Wird gespeichert…"), beside `#vote-status` in the same place. htmx shows it through `hx-indicator` on both vote forms and counts overlapping saves; `initRequestSpinner` leaves out requests whose element has `hx-indicator`. A screen reader does not hear it.
- After the UX review it shows only when a save takes longer than 300 ms, because it flashed on fast saves. It goes away 400 ms after a save that fails. The same 400 ms cover the gap known from ticket 03: an e2e test looks at every frame and is red without them.
- For ticket 04: after a failed save "Saving…" stands beside the error for up to 400 ms.
- Not checked: a real screen reader, Firefox, WebKit, a touch device.
- 2026-12-26, code review: the box on "covers no vote option that is in use" is open again: not checked on a real Safari. Safari on Apple platforms is known not to focus a tapped radio or button, and the bar went by the focused control only. It now falls back to the control last clicked; a test simulates that in Chromium by clicking without focus. Close the box after a look on an iPhone or a Mac.
- Decided by the maintainer on 2026-12-26: a screen reader does not announce "Saving…", also not on a slow save.
