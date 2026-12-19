import { expect, test } from './fixtures';
import { EditPage, StartPage } from './pages';

// ADR-0030 "fixture sheet": neutral page, brand indigo as the only accent,
// 8 px controls instead of pills, one outlined field style.
const paper = 'rgb(245, 247, 250)';
const indigo = 'rgb(26, 35, 126)';
const controlRadius = '8px';
const transparent = 'rgba(0, 0, 0, 0)';

test.describe('Fixture-sheet look', () => {
  test('start page: neutral page and an indigo primary action without a pill shape', async ({page}) => {
    const startPage = await new StartPage(page).goto();

    await expect(page.locator('body'))
      .toHaveCSS('background-color', paper);
    await expect(startPage.scrapeLink)
      .toHaveCSS('background-color', indigo);
    await expect(startPage.scrapeLink)
      .toHaveCSS('border-radius', controlRadius);
  });

  test('edit page: outlined fields and squared controls', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);
    const field = editPage.proposedDateTimeInput;

    await expect(field)
      .toHaveCSS('border-top-style', 'solid');
    // Outlined, not filled: the field wrapper carries no grey fill.
    await expect(field.locator('..'))
      .toHaveCSS('background-color', transparent);
    await expect(field.locator('..'))
      .toHaveCSS('border-radius', controlRadius);
    await expect(editPage.addProposedDateButton)
      .toHaveCSS('border-radius', controlRadius);
  });

  test('edit page: a select shows a dropdown chevron and the same focus ring as a text field', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);
    const select = editPage.addDateVenueSelect;
    const input = editPage.proposedDateTimeInput;

    // BeerCSS unsets the native arrow; the field draws its own chevron.
    const chevron = await select.locator('..')
      .evaluate((field) => getComputedStyle(field, '::after').maskImage);
    expect(chevron)
      .toContain('url(');

    await input.focus();
    await expect(input)
      .toHaveCSS('border-top-color', indigo);
    const inputOutline = await input.evaluate((el) => getComputedStyle(el).outlineStyle);

    // A key press puts the page in keyboard modality, so :focus-visible applies.
    await page.keyboard.press('Shift+Tab');
    await select.focus();
    await expect(select)
      .toHaveCSS('border-top-color', indigo);
    await expect(select)
      .toHaveCSS('outline-style', inputOutline);
  });
});
