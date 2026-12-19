# 16: Restore the dropped nested CSS rules

**What to build:** The styling the CSS rebuild (`5fddb51`) lost comes back in valid native nesting, as decided in ticket 13. The loading spinner turns and its label sits in a white card; the Opponent page's toggles line up; the classes nothing styles are gone; the guardrail's known-lists are empty.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] Modifiers are written `&.block--x`, elements `.block__el` inside their block; no `&--x` / `&__x` is left in the app stylesheets. The four flat vote-dot rules from 09 move into the nested form, with no visual change.
- [x] The global spinner's circle turns (reduced motion still stops it). Its label sits under the circle in a white card with a hairline border and the card radius, ink text; the circle is indigo on a grey track; the page behind is lightly washed out, not dimmed. Reference: variant B on branch `prototype/spinner-label` (`src/public/assets/js/prototype-spinner-label.js`, `?variant=B`).
- [x] `&.action--votable` puts checkbox and text of the Opponent page's two toggles side by side, centred, with a gap, at least 24×24 px.
- [x] `target-size.spec.js` checks the Opponent page's two toggles instead of the edit-rail toggle that 08 removed.
- [x] `redesign-headline` (with its extra span around the opponent team name) and `generate-weekday` are removed from the markup.
- [x] `KNOWN_DROPPED_RULES` keeps only `&__title` / `&__list` of the occupancy tooltip (ticket 17 removes those); `KNOWN_DEAD_CLASSES` is empty. The nested-rule check stays.
- [x] One screenshot each of the active spinner and the Opponent toggles (`scripts/screenshot.mjs`), reviewed; baselines regenerated only where they change; `npm run verify` passes.

## Comments

Decisions and evidence: ticket 13, `## Answer`. The occupancy tooltip's `&__title` / `&__list` are not restored here: ticket 17 replaces the tooltip.

2026-12-19 (implementation): The spinner got a `.global-spinner__card` wrapper around circle and label (the prototype faked the card with a fixed-size `::before`, which would clip longer labels). `--spinner-label-bg` is gone, `--spinner-overlay` is now 50 % paper, `--spinner-size` 2.5rem as in variant B. Because the circle rule is now nested (`.global-spinner .global-spinner__circle`), the reduced-motion override uses the same selector, or it would lose on specificity. The Opponent page heading passes the team name directly. The 08-concepts target-size line now names the Opponent toggles. No screenshot baseline changed (`npm run verify` passed with the committed ones), so none were regenerated. Screenshots were taken from a session seeded through `EditPage.createSession` against the dev server; the active spinner from a saved copy of the page with `is-active` set.

2026-12-19 (UX review): Spinner label weight changed from 600 to 500 (type rule: 400/500); the other `600`s in schedule.css are outside this ticket. Kept as-is: the `--surface-variant` track is faint on white (about 1.1:1), but it is variant B's colour and decorative, since the label carries the meaning. The `min-width`/`min-height` 24 px stays as the backstop ticket 13 asked for, though the toggles already measure about 38 px. Open, outside this ticket: the Votable checkbox's `aria-label` ("Your team may vote on <date>", `opponent_votable_toggle_aria`) doesn't contain the visible word "Votable" (WCAG 2.5.3 label in name); on the Opponent page the `h1` is centred, the toggles have `title` tooltips, and there are several filled buttons (Remove ×3, Add player).
