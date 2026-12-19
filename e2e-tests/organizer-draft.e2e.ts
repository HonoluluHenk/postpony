import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport } from './viewports';

const indigo = 'rgb(26, 35, 126)';

/**
 * The names of every button or link drawn as a filled (indigo) button on the
 * page. The skip link sits above the page until focused, so it does not count.
 */
async function filledButtonNames(page: Page): Promise<string[]> {
  const names: string[] = [];
  for (const control of await page.getByRole('button')
    .or(page.getByRole('link'))
    .all()) {
    if (await control.isVisible() && await control.evaluate((element, color) =>
      element.getBoundingClientRect().bottom + window.scrollY > 0
      && getComputedStyle(element).backgroundColor === color, indigo)) {
      names.push((await control.innerText()).trim());
    }
  }
  return names;
}

/** Marks the document so a reload (which would drop the mark) can be detected. */
async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.dataset['e2eMark'] = 'kept';
  });
}

async function expectSameDocument(page: Page): Promise<void> {
  await expect(page.locator('html'))
    .toHaveAttribute('data-e2e-mark', 'kept');
}

async function expectVotingView(page: Page, editPage: EditPage): Promise<void> {
  await expect(editPage.status)
    .toHaveText('Status: Voting');
  await expect(page.getByRole('heading', {name: 'Sharing links', level: 2}))
    .toBeVisible();
  await expect(editPage.homeInviteLink)
    .toBeVisible();
  await expect(page.getByRole('heading', {name: 'Proposed dates', exact: true, level: 2}))
    .toBeVisible();
  await expect(page.getByRole('heading', {name: 'Players', level: 2}))
    .toBeVisible();
}

test.describe('Organizer page: Draft', () => {
  test('offers only the generator and one date below it, with Generate the one filled button', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      const generatorHeading = page.getByRole('heading', {name: 'Generate proposed dates', level: 2});
      const addOneHeading = page.getByRole('heading', {name: 'Add one date', level: 2});
      await expect(editPage.status)
        .toHaveText('Status: Draft');
      await expect(generatorHeading)
        .toBeVisible();
      await expect(editPage.generateSubmitButton)
        .toBeVisible();
      await expect(addOneHeading)
        .toBeVisible();
      await expect(editPage.proposedDateTimeInput)
        .toBeVisible();
      const generatorBox = await generatorHeading.boundingBox();
      const addOneBox = await addOneHeading.boundingBox();
      expect(addOneBox?.y)
        .toBeGreaterThan(generatorBox?.y ?? Infinity);

      // Nothing that needs a Proposed Date.
      for (const heading of ['Sharing links', 'Proposed dates', 'Players', 'Your team votes']) {
        await expect(page.getByRole('heading', {name: heading, exact: true}))
          .toHaveCount(0);
      }
      await expect(editPage.homeInviteLink)
        .toHaveCount(0);
      await expect(editPage.opponentCaptainInviteLink)
        .toHaveCount(0);
      await expect(page.getByRole('button', {name: 'Organizer actions'}))
        .toHaveCount(0);
      await expect(editPage.exportCalendarLink)
        .toHaveCount(0);
      await expect(page.getByRole('button', {name: 'Refresh schedule check'}))
        .toHaveCount(0);
      await expect(page.getByText('No dates have been proposed yet.'))
        .toHaveCount(0);

      expect(await filledButtonNames(page))
        .toEqual(['Generate']);
    }

    await expect(page)
      .toBeAccessible();
  });

  test('switches to the Voting view without a reload when the first date is added', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);
    await markDocument(page);

    await editPage.addProposedDate('2026-03-05T20:00');

    await expect(editPage.proposedDateRows)
      .toHaveCount(1);
    await expectVotingView(page, editPage);
    await expectSameDocument(page);
  });

  test('switches to the Voting view without a reload when the generator adds the first dates', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);
    await markDocument(page);

    await editPage.generateProposedDates([{weekday: 6, time: '08:00 pm'}]);

    await expect(page.getByRole('paragraph')
      .filter({hasText: /\d+ dates? added/}))
      .toBeVisible();
    await expectVotingView(page, editPage);
    await expectSameDocument(page);
    // Generate was Draft's next step; in Voting it is no longer a filled button.
    expect(await filledButtonNames(page))
      .not
      .toContain('Generate');
  });

  test('deleting the last date in Voting says there are none and offers both add forms', async ({page}) => {
    const {editPage} = await EditPage.createSession(page, ['2026-03-05T20:00']);

    await editPage.deleteProposedDate(0);

    await expect(editPage.proposedDateRows)
      .toHaveCount(0);
    await expect(page.getByText('No dates have been proposed yet.'))
      .toBeVisible();
    await expect(editPage.status)
      .toHaveText('Status: Voting');
    await expect(editPage.proposedDateTimeInput)
      .toBeVisible();
    await editPage.openGenerateForm();
    await expect(editPage.generateSubmitButton)
      .toBeVisible();
  });
});
