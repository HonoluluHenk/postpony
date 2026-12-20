# UI tests: locators and assertions

Applies to Playwright e2e tests (`e2e-tests/`) and the Vitest browser project (`page.getBy*`, `expect.element`). Locate and assert the way a user or assistive technology perceives the UI: such tests survive refactors, double as an a11y check, and read as a specification.

## Locators

Pick the first that works:

1. `getByRole(role, {name})`: default for anything in the a11y tree (buttons, links, textboxes, headings, forms, rows). Always pass `name`; a bare `getByRole('button')` is ambiguous. Headings also pass `level` (see *Disambiguating headings* in `SKILL.md`).
2. `getByLabel`: form fields by their label.
3. `getByText`: non-interactive content. Interactive elements go by role. Exception: beer.css radios and checkboxes, toggled via their label text (*beer.css radio/checkbox gotcha* in `SKILL.md`).
4. `getByAltText`: images.
5. `getByTitle`: last semantic option; `title` is not reliably announced.
6. `getByTestId`: last resort (dynamic text, no stable name), with a comment saying why.

Structural selectors (`locator('.foo')`, ids, XPath) have one use: asserting that a class is present or absent (`toHaveClass(/is-active/)`). Reading a document attribute such as `<html lang>` is the other accepted case.

**Narrow by scope, not by index.** Chain (`getByRole('form', {name: 'Vote on Proposed Dates'}).getByText('Yes', {exact: true})`) or `.filter({hasText})`. `.first()`, `.nth()` and `.last()` are for the case where position *is* the behaviour, such as Proposed Date rows sorted by date; the test then asserts that order. Used to pick one of several same-named elements, they hide ambiguity: let strict mode fail and fix the locator or the markup.

## Assertions

Every assertion auto-retries: `expect(locator)` in Playwright, `expect.element(locator)` in Vitest browser mode. A non-retrying `expect(await locator.textContent())` flakes.

Prefer, in this order:

1. **Accessibility state**: `toHaveAccessibleName`, `toHaveAccessibleDescription`, `toHaveAccessibleErrorMessage`, `toHaveRole`, `toBeChecked`, `toBeDisabled`/`toBeEnabled`, `toBeFocused`. They read the a11y tree, so they pass only when the UI is correct for everyone.
2. **Visibility and presence**: `toBeVisible`, `toBeHidden`, `toHaveCount`. `toBeVisible` over `toBeAttached`: attached-but-hidden is not what the user sees.
3. **Content**: `toHaveText`, `toContainText`, `toHaveValue`. Match with a regex when wording may vary.
4. **Structure**: `toMatchAriaSnapshot` for whole regions (a table, a nav): one assertion pins roles, names and order.

Last resort, with a comment: `toHaveAttribute`, `toHaveCSS`, `toHaveId`, `toHaveJSProperty`. They test implementation. The class presence check above needs no comment.

## When no semantic locator or assertion fits

The markup is inaccessible. Fix the markup, then the test follows: native element first, then semantic HTML, then `<label for>`, then `aria-*` (the `semantic-html` skill).

## Examples

```ts
await page.getByRole('textbox', {name: 'Name'}).fill('Alice');
await expect(page.getByRole('heading', {level: 2, name: 'Proposed Dates'})).toBeVisible();
await expect(page.getByRole('alert')).toHaveText(/already confirmed/i);
await expect(editPage.proposedDateRows.nth(0)).toContainText('05.03.2026'); // position is the behaviour: rows sort by date
await expect(page.getByRole('navigation')).toMatchAriaSnapshot(`
  - navigation:
    - link "Home"
`);

// Vitest browser project
await expect.element(page.getByRole('button', {name: 'Sort by date'})).toHaveAccessibleName('Sort by date');
```
