# 16: Restore the dropped nested CSS rules

**What to build:** The styling the CSS rebuild (`5fddb51`) lost comes back in valid native nesting, as decided in ticket 13. The loading spinner turns and its label sits in a white card; the Opponent page's toggles line up; the classes nothing styles are gone; the guardrail's known-lists are empty.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Modifiers are written `&.block--x`, elements `.block__el` inside their block; no `&--x` / `&__x` is left in the app stylesheets. The four flat vote-dot rules from 09 move into the nested form, with no visual change.
- [ ] The global spinner's circle turns (reduced motion still stops it). Its label sits under the circle in a white card with a hairline border and the card radius, ink text; the circle is indigo on a grey track; the page behind is lightly washed out, not dimmed. Reference: variant B on branch `prototype/spinner-label` (`src/public/assets/js/prototype-spinner-label.js`, `?variant=B`).
- [ ] `&.action--votable` puts checkbox and text of the Opponent page's two toggles side by side, centred, with a gap, at least 24×24 px.
- [ ] `target-size.spec.js` checks the Opponent page's two toggles instead of the edit-rail toggle that 08 removed.
- [ ] `redesign-headline` (with its extra span around the opponent team name) and `generate-weekday` are removed from the markup.
- [ ] `KNOWN_DROPPED_RULES` keeps only `&__title` / `&__list` of the occupancy tooltip (ticket 17 removes those); `KNOWN_DEAD_CLASSES` is empty. The nested-rule check stays.
- [ ] One screenshot each of the active spinner and the Opponent toggles (`scripts/screenshot.mjs`), reviewed; baselines regenerated only where they change; `npm run verify` passes.

## Comments

Decisions and evidence: ticket 13, `## Answer`. The occupancy tooltip's `&__title` / `&__list` are not restored here: ticket 17 replaces the tooltip.
