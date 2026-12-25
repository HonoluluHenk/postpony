# 07: Four screen widths, each with one purpose

Status: needs-triage

**What to build:** The e2e tests use four widths instead of six, every width has a stated purpose, and the skills and guidelines name the same four. Tests that check the same page at the same width twice are merged.

| Name | Width | Purpose |
|---|---|---|
| `phoneSmall` | 320 px | Does it break? The smallest supported width. German and English. |
| `phone` | 390 px | Does it look right, and does it work on a phone? Screenshots, UX review, behaviour tests. |
| `tablet` | 640 px | Does it break? The tablet layout at its tightest. German. |
| `desktop` | 1280 px | Both questions. Wider screens get the same content column (46rem). |

**Why:** The CSS changes only at 399, 599 and 992 px. Between those points the layout stretches, so the narrowest width of a range usually breaks first. 360, 375, 820 and 1024 px add runs, not evidence. Accepted risk: a bug that shows only at a width in between.

**Blocked by:** 06 (`06-layout-check-on-every-page.md`). No old check goes before the new one works. 06 also settles whether 640 px is the right tablet width.

**Tests:**

- `viewports.ts`: `phoneSmall` becomes 320, `tablet` becomes 640. Its comment gives the purpose of each width.
- Edit page: `viewport-smoke.e2e.ts` and `responsive.e2e.ts` each load it at all four sizes and run axe. Keep one set, at `phone`, `tablet` and `desktop` (8 tests become 3).
- Vote tooltips (`join-voting.e2e.ts`): 6 width and language cases become 320 German, 320 English and 1280 German.
- `responsive.e2e.ts`: the 375 px test uses `phone`. Drop what the layout check of 06 or a neighbouring test already covers.
- The two scroll tests at 1024 px (`focus-management.e2e.ts`, `join-voting.e2e.ts`) use the desktop width and keep their low height: they need a page that scrolls.
- Bare numbers (390 and 1280) in the specs become `setViewport(page, name)`.
- `scraping-flow.e2e.ts`, "Select stays on the teams' line" in German at 360 px: try it at 320. If the line cannot hold there, move the test to `phone`; the layout check covers 320.

**Skills and guidelines:**

- `docs/ux-guidelines.md`: one short section with the four widths and their purposes. Other places point to it and do not repeat the reasons. "Checks" and checklist item 12 follow it.
- `app-testing` skill: when to use which width; a new width needs a reason; a test that asks "does it break?" belongs in the layout check, not in a test of its own. Its "One scan per page state" rule already names phone, tablet and desktop: keep the two in line.
- `app-ux-guidelines` skill and the `ux-reviewer` agent: look at 390 and 1280 px, and at 320 px in German for cut content.
- `scripts/screenshot.mjs`: add 320 to its widths and update its header comment, so the reviewer gets that picture.
- `css-styling` skill and the `--bp-*` comments in `design-tokens.css`: a new breakpoint adds a range, so it needs a test width too. Prefer an existing breakpoint.
- arc42 section 8: only where it names a width that changed.

Part 4 of 06 brings 320 px into the guidelines and the specs. This ticket adds the full set and the rules for using it.

- [ ] No test sets a width other than 320, 390, 640 or 1280.
- [ ] Every removed test is listed in the comments with the check that covers it now.
- [ ] A search for 360, 375, 820 and 1024 px in the tests, skills, guidelines and the `ux-reviewer` agent finds no screen width.
- [ ] The guidelines hold the only full explanation of the widths.
- [ ] `npm run verify` passes. The number of e2e tests and the run time before and after are in the comments.

## Comments
