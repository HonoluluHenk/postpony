---
name: css-styling
description: How CSS and the design system work in this project (PostPony). Use when adding or changing styles, creating new CSS, extracting design tokens, or debugging layout/theme issues. Covers BeerCSS usage, the custom design token catalog, the @layer cascade, and conventions for writing new CSS.
---

# PostPony CSS & Design System

This project uses a layered CSS architecture: **Beer.css** (Material Design 3) for layout, components, and color system, plus application-level **design tokens** for values Beer.css doesn't cover. **air-datepicker** is vendored and themed through those same tokens.

## Architecture Overview

```
beer.min.css        —  vendor: MD3 components, theme, grid, reset
air-datepicker.css  —  vendor: calendar + time sliders
design-tokens.css   —  design: all custom properties (color, type, space, radius, shadow, layout, motion, z-index)
style.css           —  design: base + shared shell (article/header card neutralisation, header chrome,
                       headings, utilities, spinner, dialogs, radio groups, picker buttons, air-datepicker theme)
schedule.css        —  design: the scheduling UI shared by edit/opponent/vote (date rail, chips, vote dots,
                       tallies, sort control, sidebar blocks, generator form, vote options)
```

### Cascade order (`@layer`)

Declared in `src/routes/layouts/main.tsx`; `style.css` and `schedule.css` are each linked after it:

```css
@import url('/assets/vendor/css/beer.min.css') layer(vendor);
@import url('/assets/vendor/css/air-datepicker.css') layer(vendor);
@layer design;
<link rel="stylesheet" href="/assets/css/design-tokens.css">
<link rel="stylesheet" href="/assets/css/style.css">
<link rel="stylesheet" href="/assets/css/schedule.css">
```

`vendor` < `design` < unlayered. The `design` layer overrides `vendor` defaults — this is why `--primary: #1a237e` beats beer.css's default `#6750a4`, and why the air-datepicker theme block in `style.css` wins over the vendored picker CSS.

### File structure

```
src/public/assets/css/
  design-tokens.css   — all :root custom properties, wrapped in @layer design
  style.css           — base + shared shell, wrapped in @layer design; six unlayered
                        @font-face declarations above the layer
  schedule.css        — the scheduling UI (edit/opponent/vote), wrapped in @layer design
src/public/assets/vendor/css/
  beer.min.css        — BeerCSS framework, loaded into @layer vendor
  air-datepicker.css  — air-datepicker v3, loaded into @layer vendor
src/public/assets/vendor/fonts/
  IBMPlexSans-*.woff2, IBMPlexSansCondensed-*.woff2  — self-hosted IBM Plex faces (OFL)
```

Only these three stylesheets and the token file are app-authored. The former prototype stylesheet is gone; its live rules now live in `schedule.css` (the `.edit-redesign` page surface). A component's rules are grouped with **native CSS nesting** under its root selector, with `&` for the self/state/variant selectors and nested `@media`/`@container` next to the component they affect.

## Design Token Catalog

All tokens live in `design-tokens.css` under `@layer design { :root { ... } }`.

### Brand

| Token       | Value     | Purpose                                   |
|-------------|-----------|-------------------------------------------|
| `--primary` | `#1a237e` | The only accent (overrides BeerCSS default) |

The other MD3 roles (`--surface`, `--on-surface`, `--surface-variant`, `--outline`, `--secondary` …) are re-pointed in the same block to the neutral ramp from `docs/ux-guidelines.md`. They are declared on `:root, body` because BeerCSS declares its theme on `body.light`.

### Warning

| Token                    | Value     | Purpose                                                        |
|--------------------------|-----------|----------------------------------------------------------------|
| `--warning-container`    | `#ffe082` | Amber MD3 container behind the "hall busy" Venue-Occupancy chip |
| `--on-warning-container` | `#3d2b00` | Text on the warning container (10.5:1 contrast)                 |

### Layout

| Token                   | Value    | Purpose                          |
|-------------------------|----------|----------------------------------|
| `--container-max-width` | `75rem`  | Max page content width           |
| `--sidebar-width`       | `300px`  | Edit-page sidebar column width   |
| `--date-cell-width`     | `11rem`  | Edit-page date-row first column  |
| `--edit-max-width`      | `72rem`  | Edit-page max content width      |

### Typography

| Token                       | Value / Derivation                              |
|-----------------------------|-------------------------------------------------|
| `--heading-scale`           | `0.875` (modular scale factor)                  |
| `--h1-size`                 | `clamp(1.5rem, 5vw, 2rem)` (base)               |
| `--h2-size` ... `--h6-size` | `calc(var(--hN-1-size) * var(--heading-scale))` |
| `--monospace-font`          | → `--font-mono` (`ui-monospace, SFMono-Regular, …`) |
| `--font-sans`               | `var(--font)` (`'IBM Plex Sans', …`)         |
| `--font-condensed`          | `'IBM Plex Sans Condensed', …`              |

BeerCSS defaults (`h1: 3.5625rem`) are oversized for this app, so the heading scale is pinned explicitly. The six `@font-face` rules for `--font` / `--font-condensed` live at the top of `style.css`, above the `@layer design` block.

### Type scale

| Token              | rem   | px (approx) |
|--------------------|-------|-------------|
| `--font-size-xs`   | 0.75  | 12          |
| `--font-size-sm`   | 0.875 | 14          |
| `--font-size-md`   | 1     | 16          |
| `--font-size-lg`   | 1.15  | ~18         |
| `--font-size-xl`   | 1.4   | ~22         |
| `--font-size-2xl`  | 1.6   | ~26         |

### Spacing

| Token         | rem   | px (approx) |
|---------------|-------|-------------|
| `--space-0-5` | 0.125 | 2           |
| `--space-1`   | 0.25  | 4           |
| `--space-1-5` | 0.375 | 6           |
| `--space-2`   | 0.5   | 8           |
| `--space-2-5` | 0.625 | 10          |
| `--space-3`   | 0.75  | 12          |
| `--space-3-5` | 0.875 | 14          |
| `--space-4`   | 1     | 16          |
| `--space-4-5` | 1.25  | 20          |
| `--space-5`   | 1.5   | 24          |
| `--space-6`   | 2     | 32          |
| `--space-7`   | 4     | 64          |

### Radius

| Token           | Value  |
|-----------------|--------|
| `--radius-xs`   | `4px`  |
| `--radius-sm`   | `6px`  |
| `--radius-md`   | `8px`  |
| `--radius-lg`   | `12px` |
| `--radius-control` | `var(--radius-md)` — buttons, fields, chips |
| `--radius-card` | `var(--radius-lg)` — dialogs, repeated-item cards |

No pill radius exists (ADR-0030). BeerCSS's hard-coded radii are pointed at these tokens in the "Framework re-theme" block of `style.css`.

### Elevation / motion / z-index

| Token          | Value |
|----------------|-------|
| `--shadow-sm`  | `0 1px 2px rgb(0 0 0 / .05)` |
| `--shadow-md`  | `0 2px 6px rgb(0 0 0 / .07)` |
| `--shadow-pop` | `0 4px 12px rgb(0 0 0 / .18)` |
| `--motion-fast` / `--motion-normal` | `150ms` / `200ms` |
| `--z-header` / `--z-tooltip` / `--z-dialog` / `--z-spinner` | `20` / `40` / `100` / `1000` |
| `--bp-phone` / `--bp-tablet` / `--bp-desktop` | `599px` / `992px` / `993px` (documentation only — custom properties can't be used inside `@media`) |

### Chips

Semantic tint pairs for the edit-page chips. The warn pair reuses the MD3 warning container/on-container so it meets WCAG 2.2 AA and survives a theme change.

| Token              | Value                    |
|--------------------|--------------------------|
| `--chip-clean-bg`  | `var(--surface-container-lowest)` |
| `--chip-clean-fg`  | `var(--on-surface-variant)`       |
| `--chip-warn-bg`   | `var(--warning-container)`    |
| `--chip-warn-fg`   | `var(--on-warning-container)` |
| `--chip-error-bg`  | `#fdecec`                |
| `--chip-error-fg`  | `var(--error)`           |

### Palette

Aliases of the ramp: `--paper` (`--background`), `--line` (`--outline-variant`, the hairline), `--ink` (`--on-surface`), `--ink-soft` (`--on-surface-variant`). Meaning colours: `--success` (`#2e7d32`, yes votes), `--warning` (`#b26a00`, the warning dot/border), BeerCSS's `--error`.

### Spinner

| Token                    | Value                 |
|--------------------------|-----------------------|
| `--spinner-size`         | `3rem`                |
| `--spinner-border-width` | `4px`                 |
| `--spinner-speed`        | `0.8s`                |
| `--spinner-overlay`      | `rgba(0, 0, 0, 0.25)` |
| `--spinner-label-bg`     | `rgba(0, 0, 0, 0.65)` |

## BeerCSS Conventions

BeerCSS provides MD3-themed classes for nearly everything. Use them first; reach for design tokens only for values BeerCSS doesn't expose.

### Layout & containers

- `.padding` — 1rem padding
- `.container` — centered content wrapper (from style.css, uses `--container-max-width`)
- `.responsive` — main content area
- `.max` — `flex: 1`
- `.shrink` — `flex-shrink: 1`

### Grid

- `.s1`–`.s12`, `.m1`–`.m12`, `.l1`–`.l12` — responsive column sizes at breakpoints 600px / 992px

### Components

- `.button`, `.field`, `.label`, `.radio`, `.checkbox`, `.chip`, `.list`, `.table`, `.toast`, `.badge`, `.tabs`, `.tooltip`, `.slider`
- Variants: `.fill` (not on fields: every field is `.field.border`), `.border` (outlined; BeerCSS has no `.outline`), `.circle`, `.transparent`, `.error`, `.success`, `.primary`, `.surface-variant`

### Utilities

- `.row`, `.grid`, `.no-wrap`, `.wrap`, `.center-align`, `.right-align`, `.white-text`, `.visually-hidden`, `.small-round`

### Color surface classes

- `.surface-variant`, `.primary`, `.error`, `.success`, `.transparent`, `.light`, `.dark`

### Scheduling UI section (`schedule.css`)

The shared proposed-dates experience (edit, opponent and vote pages) lives in `schedule.css`, grouped under the `.edit-redesign` page surface and its `.date-row` / `.side-block` / `.vote-*` components, with native nesting. The page-headline rules (`.redesign-headline`) stay unscoped because the headline renders in the shared layout header. The scheduling UI uses the framework's `993px`/`992px` breakpoints.

## Conventions for Adding Styles

1. **BeerCSS first.** If BeerCSS has a class for it, use it. Don't write custom CSS for what the framework provides.
2. **Token, not literal.** If you need a value BeerCSS doesn't expose, define a token in `design-tokens.css` and reference it. Hardcode nothing.
3. **One repetition → token.** If the same value appears twice, extract a token.
4. **New selectors go in the right file** — shared shell/global in `style.css`, scheduling UI in `schedule.css` — inside `@layer design { ... }`. Only create a new CSS file if the concern is genuinely separate (e.g., a print stylesheet).
5. **Nest component rules** under their root selector (`&` for self/state/variant selectors, nested `@media`/`@container` next to the component) so a component reads as one unit.
6. **Use BeerCSS theme variables** instead of hardcoded colors: `var(--primary)`, `var(--on-primary)`, `var(--surface-variant)`, `var(--on-surface-variant)`, `var(--error)`, `var(--overlay)`, etc.
7. **Spacing** — prefer `var(--space-N)` over ad-hoc values. If the exact gap you need isn't in the scale, consider whether it should be added to the scale.
8. **No inline `style=""` attributes in templates.** All styling goes through class names (BeerCSS or app-defined).
9. **Don't fight BeerCSS's element cards** — BeerCSS turns `article`/`header`/`section` into cards. The app neutralises `article` and `header` in `style.css` so content pages control their own surface; opt into a card via a class (`.side-block`, `.date-row`).

## Accessibility (WCAG 2.2 AA)

All styles must meet **WCAG 2.2 AA** standards. BeerCSS (Material Design 3) provides contrast-optimized theme colors out of the box — use `var(--on-*)` paired with each background token:

- **Text on surface**: `var(--on-surface)` on `var(--surface)` / `var(--surface-variant)` on `var(--on-surface-variant)`
- **Text on primary**: `var(--on-primary)` on `var(--primary)` — the `.skip-link` pattern in `style.css`
- **Error states**: `var(--error)` background with `var(--on-error)` text
- **Warning states**: `var(--on-warning-container)` on `var(--warning-container)` — the Venue-Occupancy chip

### Focus indicators

BeerCSS provides visible focus rings on interactive elements by default. The `.skip-link` in `style.css` uses an additional off-screen → on-screen pattern for keyboard-first navigation.

### Reduced motion

The spinner respects `prefers-reduced-motion: reduce` by disabling its rotation animation (`style.css`). Apply the same pattern to any new animation:

```css
@media (prefers-reduced-motion: reduce) {
    .my-animated-element {
        animation: none;
    }
}
```

### Color contrast

- Never hardcode foreground colors — always pair a beer.css surface/theme variable with its corresponding `var(--on-*)` contrast token.
- If you add a custom color (new token in `design-tokens.css`), verify its contrast ratios against WCAG 2.2 AA (4.5:1 for normal text, 3:1 for large text).
- The MD3 colour roles are set by hand in `design-tokens.css` (the ADR-0030 neutral ramp, indigo as the only accent; no runtime theme generator). Their contrast ratios are noted next to them; recheck when you change one.

### Screen reader utilities

The `.visually-hidden` class in `style.css` provides the standard screen-reader-only pattern. Use it for content that should be accessible but visually hidden (e.g., icon-only labels, skip-link text).

### Spinner accessibility

The global spinner (`#global-spinner`) uses `role="status"` and `aria-live="polite"` for screen reader announcements, plus `aria-hidden="true"` on the decorative circle element.

## When to Add a New Token

Add to `design-tokens.css` when:

- A BeerCSS variable doesn't exist for the value (`--radius-xs`, `--font-mono`, `--shadow-sm`)
- The value is specific to this app's brand (`--primary: #1a237e`)
- The value repeats across selectors and is not covered by BeerCSS
- You need a named constant for a component configuration (spinner dimensions, animation speed)

## Design Token Gotchas

- BeerCSS declares `--primary` with `#6750a4` (its default). Our `design-tokens.css` overrides it via the `@layer` cascade (`design` > `vendor`), so `var(--primary)` resolves to `#1a237e` everywhere.
- The heading size chain uses `calc()` on top of a `clamp()` base — `--h6-size` expands to a nested `calc()` string in DevTools but resolves to `~1.0258rem` once `--h1-size` hits its `2rem` ceiling.
- `--space-5` (`1.5rem`) is aliased as `.mt-4` margin-top utility for backward compatibility with templates.- `--chip-warn-bg` / `--chip-warn-fg` point at `--warning-container` / `--on-warning-container`; retheming the warning pair moves the chip with it.
- `--overlay` from BeerCSS is `rgb(0 0 0 / .5)`; the spinner uses custom `--spinner-overlay` at `0.25` opacity because the default is too heavy for a loading overlay.

## Relative paths

Paths in this skill (e.g., `src/public/assets/css/`) are relative to the project root.
