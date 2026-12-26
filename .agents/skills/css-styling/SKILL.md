---
name: css-styling
description: How the CSS is organised in this project (PostPony). Use when adding or changing styles, creating new CSS, adding a design token, or debugging layout/theme issues. Covers the @layer cascade, the files and what goes where, BeerCSS usage, and conventions for writing new CSS.
---

# PostPony CSS

How the CSS is organised. **What the UI should look like** (direction, colours and shapes, action hierarchy, page patterns, copy) is in `docs/ux-guidelines.md`; read it before changing anything visible, through the `app-ux-guidelines` skill.

## Files

```
src/routes/layouts/main.tsx              — declares the layer order, links the stylesheets
src/public/assets/vendor/css/
  beer.min.css                           — BeerCSS (Material Design 3), layer `vendor`
  air-datepicker.css                     — air-datepicker v3, layer `vendor`
src/public/assets/css/
  design-tokens.css                      — every custom property, layer `design`
  style.css                              — @font-face (unlayered, at the top), then layer `design`:
                                           base, framework re-theme, header chrome, headings,
                                           utilities, spinner, dialogs, fields and picker buttons,
                                           air-datepicker theme
  schedule.css                           — layer `design`: the scheduling UI shared by the Organizer,
                                           Opponent Captain and Participant pages (`.organizer-page`
                                           page surface, edit head, date rows, chips, vote dots,
                                           votes table, sort control, generator, vote poll)
  route-classes.spec.ts                  — guardrail: every class a route uses is defined, and no
                                           nested rule the browser drops
  design-tokens.spec.ts                  — guardrail for a few token facts
src/public/assets/vendor/fonts/          — self-hosted IBM Plex Sans and Plex Sans Condensed (OFL)
```

Only `design-tokens.css`, `style.css` and `schedule.css` are app-authored. A new file is justified only for a genuinely separate concern (a print stylesheet).

## Cascade

`main.tsx` declares the order, then links the app files:

```css
@import url('/assets/vendor/css/beer.min.css') layer(vendor);
@import url('/assets/vendor/css/air-datepicker.css') layer(vendor);
@layer design;
```

`vendor` < `design` < unlayered. Any `design` rule beats any `vendor` rule regardless of specificity, which is how the token file re-themes BeerCSS: `--primary: #1a237e` wins over BeerCSS's `#6750a4`.

## Design tokens

Every value lives in `design-tokens.css`; read the file for the catalogue, its comments give each group's purpose and contrast ratios. Facts that the file alone does not tell you:

- The MD3 colour roles are re-pointed on `:root, body`, because BeerCSS declares its theme on `body.light`; a role set on `:root` only loses by inheritance. No runtime theme generator runs.
- App tokens reference the roles (`--ink: var(--on-surface)`, `--line: var(--outline-variant)`) instead of repeating hex, so a ramp change propagates.
- BeerCSS hard-codes pill and MD3 radii. The "Framework re-theme" block at the top of `style.css` points them at `--radius-control` / `--radius-card`, once. Fix a framework shape there, not per component.
- `--bp-*` are documentation only: custom properties cannot be used in `@media`. The queries repeat the literal values (`399px`, `599px`, `992px`, `993px`). Prefer an existing breakpoint: a new one adds a range, so it needs a test width too (*Screen widths* in `docs/ux-guidelines.md`).
- Icons drawn by CSS (`--icon-chevron-down`) are SVG data URIs used as a `mask` over `background-color`, so they take a colour token.

## Writing CSS

1. **BeerCSS first.** Use its classes (`.button`, `.field`, `.chip`, `.row`, `.grid`, `.s1`–`.l12`, `.padding`, `.center-align` …) before writing CSS. Variants this app uses: `.border` for secondary buttons and for **every** field (`.field.label.border`; BeerCSS has no `.outline`, and `.fill` is not used on fields), `.transparent` for row text buttons, `.small` for compact fields.
2. **Token, not literal.** A value BeerCSS doesn't expose becomes a token in `design-tokens.css`; a value used twice becomes a token. Use the theme roles (`var(--primary)`, `var(--on-surface-variant)`, `var(--error)`) or the app aliases (`--ink`, `--ink-soft`, `--line`, `--paper`) for colour, `var(--space-N)` for spacing.
3. **Right file.** Shared shell and framework fixes in `style.css`; scheduling UI in `schedule.css`; both inside `@layer design { … }`.
4. **Nest a component under its root selector.** Use `&` for states and compound selectors (`&:hover`, `&.is-open`, `&[open]`) and put its `@media`/`@container` rules next to it. BEM modifiers and elements are written flat (`.date-row--hidden`, `.global-spinner__card`): a nested `&--x` / `&__x` is Sass syntax that browsers drop without a warning, and `route-classes.spec.ts` fails on it.
5. **Classes, never `style=""`** in templates. Every class a route uses must exist in BeerCSS or an app stylesheet (`route-classes.spec.ts`; JS and test hooks go in its `ALLOWED_HOOKS`, and a removed class's allowlist entry goes with it).
6. **Neutralised element cards.** BeerCSS turns `article`, `header` and `section` into cards; `style.css` neutralises `article` and `header`. A card is opt-in through a class (`.date-row`, `.side-block`).

## Accessibility mechanics

The contrast, focus and target-size rules are in `docs/ux-guidelines.md`; this is how the CSS meets them.

- **Focus rings.** Text inputs and selects inside a `.field` focus with BeerCSS's 2 px `--primary` border. `style.css` adds a 2 px `--primary` outline where BeerCSS removes or never draws one: `summary`, native checkboxes, selects outside a field, and BeerCSS list-row links (`all: unset` drops their ring). A new control that loses its ring gets the same outline.
- **Target size.** Wrapped labels used as controls (`.vote-radio-group .radio`, `.sort-option`, the Opponent page toggles) carry an explicit 24×24 px floor (WCAG 2.5.8).
- **Reduced motion.** Every animation and transition gets a `prefers-reduced-motion: reduce` override next to the others at the end of its file. Match the selector of the rule it overrides, or it loses on specificity (the spinner circle is `.global-spinner .global-spinner__circle`).
- **Contrast.** A new colour token gets its ratio in a comment next to it (4.5:1 text, 3:1 large text and non-text). `--outline` (`#6b7487`, 4.4:1 on the page) is for borders, not text.
- **Hidden text.** `.visually-hidden` in `style.css` is the screen-reader-only pattern.

## Gotchas

- BeerCSS gives `main.responsive` `overflow-x: hidden`, which makes it a scroll container and breaks `position: sticky`; `style.css` resets it to `visible` and puts `overflow-x: clip` on `.container` instead, whose gutter leaves room for a focus ring at the content edge.
- BeerCSS `all: unset`s a field's `input`/`select`, which drops the native select arrow (the field draws a chevron in `style.css`) and any UA focus ring.
- BeerCSS's floating-label notch (`label::after`) is drawn over the input's border; narrow fields with long labels show the border running through the label. Narrow fields take an `aria-label` instead of a floating label (the generator rows).
- `.mt-2` / `.mt-4` are app utilities (`--space-3` / `--space-5`), not BeerCSS ones.
- The heading sizes are a `calc()` chain on a `clamp()` base (`--h1-size`); DevTools shows the nested `calc()` string, not a number.
