# 39: Escape closes a tooltip

**What to build:** The user's decision on an open point in ticket 35's `## Comments`: pressing Escape hides a visible tooltip and leaves focus where it is (WCAG 1.4.13 "dismissible"). Today Escape does nothing. It hurts most on the pinned "Set all" bar, where the tooltip covers the date row scrolled under the bar.

Scope: the join page's vote-option tooltips (date cards and the Set-all bar), and every other tooltip with the same markup (`<span class="tooltip" role="tooltip">` inside its trigger): the Organizer page's availability-band tooltips (`sort-control.tsx`), the refresh-schedule-check tooltips (Organizer and Opponent pages) and the matches page's "window ended" tooltip (ticket 28). One small handler in `src/public/assets/js/ui.js`, delegated on `document`: no listener per element, no new dependency. After Escape the tooltip stays hidden until focus and hover have both left that control; coming back (focus or hover) shows it again. Hover and focus behaviour from ticket 35 stays as it is.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Browser spec (Vitest browser project) for the handler: Escape hides a focused or hovered control's tooltip, focus stays, re-entering shows it again.
- [ ] e2e on the join page (Set-all bar and a date card, 390 and 1280 px): focus an option → its tooltip is visible → Escape → hidden, focus unchanged → focus it again → visible.
- [ ] One e2e on another tooltip the handler covers.
- [ ] axe passes; no baseline changes.
