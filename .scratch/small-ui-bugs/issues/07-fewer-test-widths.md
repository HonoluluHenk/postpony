# 07: Four screen widths, each with one purpose

Status: done

**What to build:** The e2e tests use four widths instead of seven, every width has a stated purpose, and the skills and guidelines name the same four. A lint rule rejects any other width. Tests that check the same page at the same width twice are merged.

| Name | Width | Purpose |
|---|---|---|
| `phoneSmall` | 320 px | Does it break? The smallest supported width. German and English. |
| `phone` | 390 px | Does it look right, and does it work on a phone? Screenshots, UX review, behaviour tests. |
| `tablet` | 640 px | Does it break? The tablet layout at its tightest. German. |
| `desktop` | 1280 px | Both questions. Wider screens get the same content column (46rem). |

**Why:** The CSS changes only at 399, 599 and 992 px. Between those points the layout stretches, so the narrowest width of a range usually breaks first. 360, 375, 393, 820 and 1024 px add runs, not evidence. Accepted risk: a bug that shows only at a width in between.

**Blocked by:** 06 (`06-layout-check-on-every-page.md`). No old check goes before the new one works. 06 also settles whether 640 px is the right tablet width.

**Tests:**

- `viewports.ts`: `phoneSmall` becomes 320, `tablet` becomes 640. Its comment gives the purpose of each width.
- Edit page: `viewport-smoke.e2e.ts` and `responsive.e2e.ts` each load it at all four sizes and run axe. Keep one set, at `phone`, `tablet` and `desktop` (8 tests become 3).
- Vote tooltips (`join-voting.e2e.ts`): 6 width and language cases become 320 German, 320 English and 1280 German.
- `responsive.e2e.ts`: the 375 px test uses `phone`. Drop what the layout check of 06 or a neighbouring test already covers.
- The two scroll tests at 1024 px (`focus-management.e2e.ts`, `join-voting.e2e.ts`) use the desktop width and keep their low height: they need a page that scrolls.
- Bare numbers (390 and 1280) in the specs become `setViewport(page, name)`.
- `date-picker.e2e.ts` takes 393 px from Playwright's "Pixel 5" preset. It keeps the touch settings it needs and takes its size from `viewports.phone`.
- `scraping-flow.e2e.ts`, "Select stays on the teams' line" in German at 360 px: try it at 320. If the line cannot hold there, move the test to `phone`; the layout check covers 320.

**One constant, enforced by lint:**

- `viewports` in `e2e-tests/viewports.ts` is the only place with a width. `playwright.config.ts` (default viewport) and `scripts/screenshot.mjs` import it instead of repeating numbers. A plain Node script can import this file (tried on Node 26).
- `setViewport(page, name)` stays the only way to resize. It gets an optional height for tests that need a low window: `setViewport(page, 'desktop', { height: 400 })`. An unknown name already fails the type check.
- `eslint.config.js` gets a `viewportSyntax` list, next to `newContextSyntax`, for `e2e-tests/**` and `playwright.config.ts`. `viewports.ts` is exempt from this list only. A later `no-restricted-syntax` entry replaces an earlier one, so each entry repeats the lists that still apply.
  - `MemberExpression[property.name='setViewportSize']`: use `setViewport(page, name)`.
  - `Property[key.name='viewport'] > ObjectExpression`: use `viewports.<name>`.
  - `MemberExpression[object.name='devices']`, in `e2e-tests/**` only: a device preset brings its own width.
- The first two selectors were tried on 2026-12-26: they report all 10 places that set a size directly today, and allow `viewport: viewports.phone`. The third is not tried.
- Not covered: a width that reaches Playwright through a variable, such as `viewport: size`. Review catches that.

**Skills and guidelines:**

- `docs/ux-guidelines.md`: one short section with the four widths and their purposes. Other places point to it and do not repeat the reasons. "Checks" and checklist item 12 follow it.
- `app-testing` skill: when to use which width; sizes come from `viewports.ts`, and lint rejects others; a new width needs a reason there; a test that asks "does it break?" belongs in the layout check, not in a test of its own. Its "One scan per page state" rule already names phone, tablet and desktop: keep the two in line.
- `app-ux-guidelines` skill and the `ux-reviewer` agent: look at 390 and 1280 px, and at 320 px in German for cut content.
- `scripts/screenshot.mjs`: take 320, 390 and 1280 from `viewports` and update its header comment, so the reviewer gets that picture.
- `css-styling` skill and the `--bp-*` comments in `design-tokens.css`: a new breakpoint adds a range, so it needs a test width too. Prefer an existing breakpoint.
- arc42 section 8: only where it names a width that changed.

Part 4 of 06 brings 320 px into the guidelines and the specs. This ticket adds the full set and the rules for using it.

- [x] No test sets a width other than 320, 390, 640 or 1280, and `npm run lint` fails when one does: by `setViewportSize`, by a `viewport` object and by a device preset.
- [x] Every removed test is listed in the comments with the check that covers it now.
- [x] A search for 360, 375, 393, 820 and 1024 px in the tests, skills, guidelines and the `ux-reviewer` agent finds no screen width.
- [x] The guidelines hold the only full explanation of the widths.
- [x] `npm run verify` passes. The number of e2e tests and the run time before and after are in the comments.

## Comments

### Tests (2026-12-26)

288 e2e tests on `main`, 300 with the layout check of 06, 291 after this ticket.

| Removed or merged | Covered now by |
|---|---|
| Edit page, axe at `phoneSmall` (`viewport-smoke`) | the axe scan at `phone`: same page state, the phone layout; cut content: `layout.e2e.ts` |
| Edit page, no overflow and axe at four sizes (`responsive`, removed in 06) | `layout.e2e.ts`; axe: `viewport-smoke` at `phone`, `tablet`, `desktop` |
| Vote page at `phoneSmall`: axe, and "set-all row wraps, 44px targets" | merged into one test; "inside the screen": `layout.e2e.ts` |
| "longer German radio labels stay inside the smallest phone" | `layout.e2e.ts` (join, German, 320 px); axe in German at 320 px: "Vote tooltips" and "While a Vote saves slowly" |
| Vote tooltips, 390 px German and English | "phone, German: dates read like the head …" (390 px), and the 320 px cases |
| Vote tooltips, 1280 px English | 1280 px German: longer texts, same layout |
| "Vote-dot count on phone" | "phone viewport: wrapped header, vote dots, reachable invite links", now at `phone` |
| "Invitation link row on phone" | the same test |
| Date row with all chips at `tablet` | `layout.e2e.ts` at 640 px; the `phone` case stays |

- 640 px is the right tablet width: the generator shows its three columns there (176, 176 and 232 px).
- "Select stays on the teams' line" in German does not hold at 320 px, so it runs at `phone`.
- The touch date picker keeps `isMobile` and `hasTouch`; the preset's user agent is gone, the picker's code does not read it.
- Lint, each tried with a temporary violation: `setViewportSize`, a `viewport` object (in a spec and in `playwright.config.ts`) and `devices[…]` in a spec fail; `viewport: viewports.phone` passes; the `newContext` rule still reports.
- The UX review of the built pages added 5 tests: 291 became 296.
- 2026-12-26, one container run each, same machine: `main` 288 tests in 50.4 s, this branch (tickets 01 to 07) 296 tests in 1.1 min. `npm run verify` is green.
