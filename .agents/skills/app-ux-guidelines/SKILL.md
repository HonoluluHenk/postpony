---
name: app-ux-guidelines
description: UX and visual rules for PostPony pages, plus the anti-slop check before a page counts as done. Use when building, changing or reviewing any page, view or UI copy.
---

# PostPony UX guidelines

Nothing in PostPony should look AI-made. The rules live in `docs/ux-guidelines.md`: direction, layout, actions, colour and shape, type, copy, and the checklist. This skill is how to apply them.

## Steps

1. **Read `docs/ux-guidelines.md` in full** before changing any page, view or UI text.
2. **Build to the rules.** When polishing or redesigning an existing screen, run the `unslop` skill and take its direction from the guidelines' Direction section; the direction is already decided.
3. **Look at every page you touched** at 390 px and at 1280 px, in each state it can be in: `node scripts/screenshot.mjs <url> <out-dir> [name]` writes full-page screenshots at these widths and at 320 px. Take German ones too, and check the 320 px picture for cut content. A full-page picture shows no focus, no open tooltip and no scroll position, so also use the page in the browser, at 320 px too: Tab through it, and scroll halfway. Walk the guidelines' checklist per page and state. Done when every item passes on every one.
4. **Pass the done gate** below.
5. **Hand the pages to the `ux-reviewer` agent** for a read that is not anchored on your work. Fix what it finds, or report why a finding does not apply.

A rule the user decides during the work goes into `docs/ux-guidelines.md`, the single source of truth, and into an ADR when it is hard to reverse.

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
