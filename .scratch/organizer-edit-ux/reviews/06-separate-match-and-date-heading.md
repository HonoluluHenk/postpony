# Review: 06 Separate Match and Date Heading

**Reviewed commit:** `6b74e9d91ef893eff0e4aef1325509a8973baa9b`

**Fixed point:** `2d1a399434464c7582db2185190df92c2a10408c`

## Standards

- **Hard standards breach — `src/public/assets/css/schedule.css:44–49`:** `white-space: nowrap` reimplements BeerCSS’s documented `.no-wrap` utility. This conflicts with `.agents/skills/css-styling/SKILL.md` (“BeerCSS first” / “If BeerCSS has a class for it, use it”). Add `no-wrap` to the JSX wrapper and remove the declaration.
- **Judgment call — Duplicated Code — `e2e-tests/organizer-edit-heading-separation.e2e.ts:35–43`:** The same assertion block runs at desktop and phone widths:

  ```ts
  await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
  await expect(editPage.heading).toHaveAccessibleName(HEADING_NAME);
  await expectMatchAndDateSeparated(editPage);
  ```

  Extract a shared viewport-check helper; keep both viewport checks.

## Spec

No findings. Ticket lines 3 and 9–12 are covered, including 390px and desktop E2E checks. No scope creep or apparently incorrect behavior found.

**Summary:** Standards: 2 findings (worst: documented BeerCSS utility breach); Spec: 0 findings.
