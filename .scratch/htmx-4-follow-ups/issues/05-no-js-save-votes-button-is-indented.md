# 05: "Save votes" lines up with the date cards without JavaScript

Status: done

**What to build:** On the vote page without JavaScript, the "Save votes" button starts at the same left edge as the date cards above it. Today it starts 8 px further right.

**Seen on:** Vote page without JavaScript, UX review of `.scratch/htmx-4/issues/02-set-all-as-its-own-form.md`, 2026-12-26. It existed before that ticket. Severity: low. With JavaScript the button is not there.

**Cause:** Not proved. Likely the side margin that BeerCSS gives every button. `.vote-save-actions` (`src/public/assets/css/schedule.css`) sets only the space above.

**Blocked by:** None.

- [x] Without JavaScript, the left edge of "Save votes" matches the left edge of the date cards at 320, 390 and 1280 px.
- [x] The button's focus ring shows in full.
- [x] The page with JavaScript looks as before.

## Comments

- 2026-12-26, implemented: the button has the class `no-margin`, like the calendar export. Cause confirmed: the side margin of BeerCSS. One e2e test per width.
