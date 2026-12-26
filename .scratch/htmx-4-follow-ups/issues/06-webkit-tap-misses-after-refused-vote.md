# 06: In WebKit the next tap hits the right vote option after a refused save

Status: done

**What to build:** After a Vote was refused and the error message shows, the next tap on a vote option selects that option in WebKit too, as it does in Chromium and Firefox. Today the tap misses.

**Seen on:** Vote page in Playwright's WebKit at 390 px, scrolled down, after a refused save: 10 of 10 runs. 0 of 10 before `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md` (UX review, 2026-12-26). So the htmx 4 migration caused it. Not checked in Safari on an iPhone.

**Cause (from the UX review):** The error message appears above the vote options and pushes them down by 68 px. WebKit moves the page back only at the next press, so the option is no longer under the finger. Before ticket 03 the vote options were disabled during a save.

**Option, not tested:** an error container that takes no space in the page, for example one that lies over it. That changes how errors look on every page, so it needs the maintainer's decision and a UX review.

**Blocked by:** None. `04-failed-save-shows-no-error.md` shows more messages in the same container, so the fault would occur more often: do this one first, or both together. `01-webkit-page-jumps-when-hiding-a-date.md` is another scroll fault in WebKit and may have a related cause.

- [x] In WebKit at 390 px, on a scrolled vote page, a tap right after a refused save selects the option under the finger, in 10 of 10 runs.
- [ ] The error message is seen without scrolling and is announced to a screen reader.
- [x] If the error container changes: every page that shows errors is reviewed by the `ux-reviewer` agent.
- [ ] Checked once in Safari on a real iPhone.

## Comments

- 2026-12-26, from the UX review of ticket 04: Chromium has the shift too, but only at the top of the page (92 px at 390 px width, 68 px at 1280 px); on a scrolled page it does not move. A second tap at the same place hit a gap, a heading or the card above, not a wrong option. The message of ticket 04 uses the same container, so the shift now also comes after a lost connection, and the options move back up when the next save removes the message.
- 2026-12-26, same review: on a scrolled vote page an error message covers the "Set all" bar. Ticket 04 moves the bar only after a failed "Set all" without an answer; an error from the server still covers it.
- Decided by the maintainer on 2026-12-26: the message lies over the page, on every page.
- 2026-12-26, implemented: an error that comes while the page is in use takes no room and lies on the site header (`#error-container` in `style.css`). An error the page arrives with, such as "not found", still does. Two e2e tests, at the top of the page and scrolled; they pass in Chromium, Firefox and WebKit, 15 times each in Chromium and WebKit. The one at the top fails in Chromium without the fix.
- UX review: the first version lay under the header and covered the start page's only button, so it could not be pressed again. On the header it covers the logo and the language choice until the next success. One e2e test per width presses the button again. A press on the message closes it: a failed logo link could not be pressed again otherwise. Older, not changed: a control used within about 90 px of the top of a scrolled page ends up under the message; scrolling up frees it.
- Open: no real screen reader and no real iPhone was used. The alert element and its role are unchanged.
