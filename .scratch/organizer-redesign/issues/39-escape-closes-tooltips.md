# 39: Escape closes a tooltip

**What to build:** The user's decision on an open point in ticket 35's `## Comments`: pressing Escape hides a visible tooltip and leaves focus where it is (WCAG 1.4.13 "dismissible"). Today Escape does nothing. It hurts most on the pinned "Set all" bar, where the tooltip covers the date row scrolled under the bar.

Scope: the join page's vote-option tooltips (date cards and the Set-all bar), and every other tooltip with the same markup (`<span class="tooltip" role="tooltip">` inside its trigger): the Organizer page's availability-band tooltips (`sort-control.tsx`), the refresh-schedule-check tooltips (Organizer and Opponent pages) and the matches page's "window ended" tooltip (ticket 28). One small handler in `src/public/assets/js/ui.js`, delegated on `document`: no listener per element, no new dependency. After Escape the tooltip stays hidden until focus and hover have both left that control; coming back (focus or hover) shows it again. Hover and focus behaviour from ticket 35 stays as it is.

**Blocked by:** None

**Status:** done

- [x] Browser spec (Vitest browser project) for the handler: Escape hides a focused or hovered control's tooltip, focus stays, re-entering shows it again.
- [x] e2e on the join page (Set-all bar and a date card, 390 and 1280 px): focus an option → its tooltip is visible → Escape → hidden, focus unchanged → focus it again → visible.
- [x] One e2e on another tooltip the handler covers.
- [x] axe passes; no baseline changes.

## Comments

2026-12-20 (implementation):
- **Handler:** `initTooltipDismiss` (`ui.js`, wired in `main.js` beside the other delegated handlers). On Escape it marks every trigger whose `[role="tooltip"]` child is revealed by `:hover` or `:focus-within` with `data-tooltip-dismissed`. A `focusout`/`mouseout` listener clears the mark once focus and pointer have both left the trigger. One rule in `style.css` hides a marked trigger's tooltip; it is `!important` so it wins over every page's reveal rule, whatever their specificity. Escape is not `preventDefault`ed, so dialogs still close with it. The mark goes on the generic pattern, so the availability-band, refresh-check and "Too late" tooltips are covered too. The venue occupancy UI has no tooltip.
- **Save swap (ux-reviewer should-fix, fixed):** Escape on the pinned "Set all: No" followed by Enter saved, re-rendered the form, refocused the button, and the tooltip came back over the date row. The vote focus record now carries `dismissed`, and `restoreVoteFocus` marks the re-rendered option again. The same applies to a radio saved after Escape.
- **Tests:** browser spec `tooltips.spec.js` runs against the real stylesheets. It covers focus, hover, the "both must leave" rule and other keys. `ui.spec.js` covers the save carry-over. e2e `Escape hides a vote tooltip` at 390 and 1280 px checks a date card radio and Set all: hidden, focus unchanged, back on refocus, still hidden after a save. A second e2e checks the matches page "Too late" tooltip. axe passes in all three. The e2e tests were red without the handler (and without the carry-over). No baseline changed.
- **ux-reviewer** (390/1280, en; cards, Set all in flow and pinned, matches page): WCAG 1.4.13 dismissible, hoverable and persistent all pass; no must-fix. Nits: the sibling-hover case is now documented in the handler's comment. Playwright's `getByRole('tooltip')` cannot find a dismissed tooltip, because it is visibility hidden: a later check on one needs `includeHidden: true`.
