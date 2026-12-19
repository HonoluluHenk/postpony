# 01: Fixture-sheet look, app-wide

**What to build:** Every page of the app gets the look from ADR-0030: neutral cool-grey surfaces, the brand indigo as the only accent, controls with an 8–10 px radius instead of pills, and one outlined field style. Layout and wording do not change in this ticket.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] The neutral ramp, the single accent, the control and card radii and the outlined field style are set in the design-token layer, so the framework is re-themed from one place and not per component.
- [x] No page shows a tinted (lavender) surface, a pill-shaped button or a filled grey text field.
- [x] Green, amber and red appear only on votes, exception chips and errors.
- [x] Text and controls meet WCAG AA contrast on the new surfaces; every control has a visible focus ring; the axe matcher passes on all pages that have it today.
- [x] Only classes that exist in the framework or the app stylesheets are used.
- [x] All screenshot baselines are regenerated once and reviewed; `npm run verify` passes.
- [x] The Design Slop Cop gate from the UX-guidelines skill is run on the start page and the Organizer page; remaining flags are listed as named false positives in the ticket comments.

## Comments

**Implementation (organizer-redesign-01).**
- The MD3 colour roles are re-pointed on `:root, body` in `design-tokens.css` (BeerCSS declares its theme on `body.light`). The runtime theme generator (`ui('theme')` + `material-dynamic-colors.min.js`) was the source of the lavender tint; it is removed. Radii: `--radius-control` 8 px, `--radius-card` 12 px; one "Framework re-theme" block in `style.css` points BeerCSS's hard-coded radii at them. Every field is `.field.border`; `fill` was dropped from four fields.
- Deviations beyond the restyle: yes-vote dots are green (`--success`) instead of indigo; the clean chip is neutral; the bookmark callout lost its 4 px accent stripe (Slop Cop "accent stripe"); links and native checkboxes/radios take the accent; dialogs are white; the footer is page colour with a hairline instead of a fourth grey.
- Focus rings added for `summary`, native checkboxes, `select`, and BeerCSS list-row links (`all: unset` killed theirs).
- E2E: new `fixture-sheet-look.e2e.ts` (page colour, indigo primary, 8 px radius, outlined field). Specs that located `.toast.success` (a class no stylesheet defines) now find the visible paragraph.
- Found and fixed on the way: `scripts/setup-worktree.sh` ran `npm run e2e` through backticks in an unquoted heredoc and pasted the output into `.env` (separate commit).

**Slop Cop:** start page 0/14, Organizer page (Voting, one date) 0/14 after removing the accent stripe. ux-reviewer also got 0 on scrape, join and opponent. No false positives to name.

**Classes that exist in no stylesheet, kept on purpose** (JS or test hooks, not styling): `side-details` (ui.js, e2e; goes with the sidebar in 04), `votes-details` (unit specs; 09), `redesign-headline` / `redesign-headline-sep` (unit specs; the separator goes in 04), `clash-row`, `action--accepted`, `action--opponent-votable` (e2e page objects). Removed: `gap`, `items-center`, `toast`, `success`, `top`, `opponent-view`.

**Open points.**
- `--outline` / muted `#6b7487` is 4.4:1 on the page colour: fine for borders (3:1), short of 4.5:1 for small text. Nothing uses it as text now; docs/ux-guidelines.md lists it as the muted text colour, so either darken it (`#636c7f` ≈ 4.9:1) or keep muted text on white only.
- BeerCSS's floating-label notch: `label::after` and the input's clip overlap by 1rem, which shows as a slightly darker dash at fractional zoom; the generator's narrow fields draw the border through "Venue match limit (Mo)" (in the old baseline too; 06 removes those labels).
- The trash button turns red on hover (`.action--outline:hover`). Kept as a destructive-action warning; say if it should go neutral.
- Pre-existing, for later tickets: the datepicker year renders in `<i>` and picks up the icon font; the datepicker uses the system font; the start page `h2` is secondary grey via `.surface-variant` (03 redoes the page).
