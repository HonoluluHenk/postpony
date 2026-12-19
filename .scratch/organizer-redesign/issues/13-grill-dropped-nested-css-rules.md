# 13: Grill: what to do about the dropped nested CSS rules

**Type:** grilling

**What to decide:** How and when to restore the styling that the CSS rebuild in `5fddb51` (2026-09-21) lost, and how to stop it from happening again. This is a grilling ticket: its output is a set of decisions recorded under `## Answer`, plus follow-up tickets. No code changes here.

**Blocked by:** None. It should be resolved before ticket 01 lands, because the fixture-sheet look relies on the vote dots.

**Status:** ready-for-human

## Facts (looked up, not to be asked)

- The rebuild wrote modifier and element classes as nested `&--x` and `&__x` rules. Native CSS nesting does not join names the way Sass does, and the app serves its CSS unprocessed, so browsers drop these rules. Confirmed in headless Chromium 153: in `.action { &--primary {…} &.on {…} }` only `&.on` survives in the CSSOM.
- Eleven rules are affected:

  | Stylesheet | Rules | Effect |
  |---|---|---|
  | `schedule.css` | `&--yes`, `&--no`, `&--ifnecessary`, `&--none` on the vote dot | All vote dots look alike; the vote colours are gone |
  | `schedule.css` | `&--primary`, `&--outline`, `&--votable` on the date action | No primary or outline variant; the 24×24 px minimum target on the votable toggle is gone (accessibility) |
  | `schedule.css` | `&__title`, `&__list` on the occupancy tooltip | Tooltip title and list unstyled |
  | `style.css` | `&__circle`, `&__label` on the global spinner | Spinner label unstyled; the circle keeps only its reduced-motion rule |

- That the pages look broken is inferred from the CSSOM check and from reading the CSS. Nobody has compared screenshots, and the committed baselines were generated with the rules already dropped.
- Other classes in the markup that no stylesheet defines, recorded as `KNOWN_DEAD_CLASSES` in the route-classes test (branch `chore/retro-guardrails`): `gap` and `items-center` (utility names nothing defines), `toast` and `success` (BeerCSS 3 has `snackbar` only), `redesign-headline` and `redesign-headline-sep` (rules removed in the rebuild), `votes-details` and `opponent-view` (never styled).
- The route-classes test reads `class` attributes only, so it missed the vote-dot classes, which are built in a helper function. The same spec now also fails on any nested `&--x` / `&__x` rule in the app stylesheets beyond the eleven recorded as `KNOWN_DROPPED_RULES`, so no new one can be added and each fix must delete its entry.
- Tickets 01 to 12 of this folder restyle and rebuild the affected pages. Ticket 01 is in progress in another worktree. Ticket 08 replaces the date-action buttons; ticket 09 reworks the vote dots.

## Questions to grill

1. **Fix now or fold into the redesign?** Restore the eleven rules as a standalone fix on `main` first, or let tickets 01, 08 and 09 absorb them? A standalone fix changes the screenshot baselines once more and may collide with ticket 01; folding in leaves production with colourless vote dots and the missing target size until those tickets land.
2. **Is the lost 24×24 px target size urgent on its own?** It is an accessibility rule (ADR-0004). Does it get fixed immediately regardless of the answer to question 1?
3. **Which form do the rules take?** Flat selectors (`.vote-dot--yes`), valid native nesting (`&.vote-dot--yes`), or a build step that supports Sass-style joining? A build step is a new dependency and changes how CSS is served.
4. **Do the names stay BEM-style?** Or do modifiers become separate state classes or attributes (`.vote-dot.yes`, `data-vote="yes"`), which nest validly and would have been caught by the route-classes test?
5. **Which restored styles are still wanted?** The redesign replaces the date-action variants with one filled Confirm and text buttons. Are `--primary` and `--outline` restored at all, or deleted with their markup?
6. **What happens to the other dead classes?** For each of `gap`, `items-center`, `toast`, `success`, `redesign-headline`, `redesign-headline-sep`, `votes-details`, `opponent-view`: remove from the markup, or define? Does `toast` become BeerCSS `snackbar`, or an inline status as the UX guidelines suggest?
7. **Is the guardrail enough?** The spec now blocks new nested `&--x` / `&__x` rules. Is that sufficient, or should the class scan also follow classes built in helper functions, or a stylelint dependency replace both?
8. **How is the damage confirmed?** Screenshot the affected states before and after with `scripts/screenshot.mjs`, or accept the CSSOM evidence?
9. **Who fixes it and where?** In the worktree of ticket 01, in the `chore/retro-guardrails` branch, or in a new ticket of this folder with its own blocking edges?

## Answer

*(to be filled when resolved)*

## Comments

2026-12-19: Found by the route-classes test added in the session retro. The dead classes were deliberately left in place so the fix would not collide with the restyle in progress.
