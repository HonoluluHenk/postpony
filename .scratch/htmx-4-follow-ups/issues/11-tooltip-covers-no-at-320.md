# 11: The tooltip of "Yes" does not block "No" on a narrow phone

Status: done

**What to build:** A Participant on a 320 px wide touch screen who tapped "Yes" can tap "No" on the same date at once, and the Vote changes. Today the tooltip of "Yes" lies over "No", and the tap on "No" does nothing.

**Seen on:** Vote page at 320 px, in English, with touch (UX review of `04-failed-save-shows-no-error.md`, 2026-12-26). It is older than the htmx 4 migration. Not checked in German, or on a real phone.

**Cause:** Not proved. The tooltip opens on focus or hover and stays after the tap. It probably catches the next tap.

**Options, not tested:**

- The tooltip lets taps through to the option beneath it.
- The tooltip does not open on touch, or closes after the tap.
- The tooltip opens where it covers no option of its date.

**Blocked by:** None. Two UX reviews also report that a tapped option keeps its tooltip open, at every width. `.scratch/small-ui-bugs/issues/04-no-tooltip-cut-at-320.md` changes the tooltips at the same width.

- [x] At 320 px with touch, in English and German, every option of a date can be tapped right after any other one, and the Vote changes each time.
- [x] The tooltips still open for mouse and keyboard, and Escape still closes them.
- [x] An e2e test with touch covers "Yes" followed by "No". It fails without the fix.
- [x] The `ux-reviewer` agent has reviewed the vote view.

## Comments

- 2026-12-26, implemented: where the main pointer is a finger (`pointer: coarse`), taps go through the tooltip. Proved: the tooltip caught the tap. Of all pairs of options, in both languages, at 320 and 390 px, only "Yes" then "No" at 320 px in English failed, in Chromium. With a mouse nothing changes, because its user may move onto a tooltip (WCAG 1.4.13).
