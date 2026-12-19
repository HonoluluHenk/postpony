---
name: app-ux-guidelines
description: UX and visual rules for PostPony pages, plus the anti-slop check before a page counts as done. Use when building, changing or reviewing any page, view or UI copy.
---

# PostPony UX guidelines

Nothing in PostPony should look AI-made.

## Rules

- **Let the layout do the explaining.** Carry meaning with grouping, order, hierarchy and one clear primary action. Add a secondary label, subtitle, helper text or section description only where the layout can't carry the meaning. Visible field labels and accessible names stay: they're accessibility, not decoration.
- **Every claim is real.** Show only data the app actually has. Never invent testimonials, logos, user counts or stats.
- **Polishing or redesigning a screen:** run the `unslop` skill. It ranked best for Opus 5.5 on [slop-bench](https://daily.dev/slop-bench.md).

## Done gate: Design Slop Cop

A page is done when Slop Cop scores it **0**, or when every pattern it still flags is a named false positive (the tool's author measured roughly 5–10% false positives).

1. Start the dev server (`npm run dev`) and open each page you touched. For edit and join pages, create a postponement first and use its URL.
2. Run `design-slop-cop <url> --json` on each page. It's pinned in `mise.toml`.
3. Fix every flagged pattern and run it again. List any false positives you leave in your report, with the evidence Slop Cop gave.

First run on a machine: mise skips the package's postinstall, so Chromium is missing ("Could not launch Chromium"). Its Playwright version differs from the project's, so install Chromium through its own copy:

```bash
mise x -- node "$(find "$(mise where npm:github:AdrianKrebs/design-slop-cop)" -path '*node_modules/playwright/cli.js' | head -1)" install chromium
```

## Monthly setup check

Last checked: **2026-12-19**. If today is a month or more past that date, re-read <https://daily.dev/slop-bench.md> before doing anything else. Tell the user if the top setup for the model you run on has changed, or if the page names new AI design tells. Then update the date above.
