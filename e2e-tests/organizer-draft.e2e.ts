import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setToday } from './test-clock';
import { setViewport } from './viewports';

/** Marks the document so a reload (which would drop the mark) can be detected. */
async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.dataset['e2eMark'] = 'kept';
  });
}

async function expectSameDocument(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('data-e2e-mark', 'kept');
}

async function expectVotingView(page: Page, editPage: EditPage): Promise<void> {
  await expect(editPage.status).toHaveText('Status: Voting');
  await expect(page.getByRole('heading', { name: 'Sharing links', level: 2 })).toBeVisible();
  await expect(editPage.homeInviteLink).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Proposed dates', exact: true, level: 2 }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Players', level: 2 })).toBeVisible();
}

test.describe('Organizer page: Draft', () => {
  test('offers only the generator and one date below it, with Generate the one filled button', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      const generatorHeading = page.getByRole('heading', {
        name: 'Generate proposed dates',
        level: 2,
      });
      const addOneHeading = page.getByRole('heading', { name: 'Add one date', level: 2 });
      await expect(editPage.status).toHaveText('Status: Draft');
      await expect(generatorHeading).toBeVisible();
      await expect(editPage.generateSubmitButton).toBeVisible();
      await expect(addOneHeading).toBeVisible();
      await expect(editPage.proposedDateTimeInput).toBeVisible();
      const generatorBox = await generatorHeading.boundingBox();
      const addOneBox = await addOneHeading.boundingBox();
      expect(addOneBox?.y).toBeGreaterThan(generatorBox?.y ?? Infinity);

      // Nothing that needs a Proposed Date.
      for (const heading of ['Sharing links', 'Proposed dates', 'Players', 'Votes by player']) {
        await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(0);
      }
      await expect(editPage.homeInviteLink).toHaveCount(0);
      await expect(editPage.opponentCaptainInviteLink).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Organizer actions' })).toHaveCount(0);
      await expect(editPage.exportCalendarLink).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Refresh schedule check' })).toHaveCount(0);
      await expect(page.getByText('No dates have been proposed yet.')).toHaveCount(0);

      expect(await filledButtonNames(page)).toEqual(['Generate']);
    }

    await expect(page).toBeAccessible();
  });

  test('switches to the Voting view without a reload when the first date is added', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page);
    await markDocument(page);

    await editPage.addProposedDate('2027-01-14T20:00');

    await expect(editPage.proposedDateRows).toHaveCount(1);
    await expectVotingView(page, editPage);
    await expectSameDocument(page);
  });

  test('switches to the Voting view without a reload when the generator adds the first dates', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page);
    await markDocument(page);

    await editPage.generateProposedDates([{ weekday: 6, time: '08:00 pm' }]);

    await expect(page.getByRole('paragraph').filter({ hasText: /\d+ dates? added/ })).toBeVisible();
    await expectVotingView(page, editPage);
    await expectSameDocument(page);
    // Generate was Draft's next step; in Voting it is no longer a filled button.
    expect(await filledButtonNames(page)).not.toContain('Generate');
  });

  test('in German, Generate works with its default range (the To date keeps day before month)', async ({
    page,
  }) => {
    await EditPage.createSession(page);
    const germanUrl = new URL(page.url());
    germanUrl.searchParams.set('lang', 'de-CH');
    await page.goto(germanUrl.toString());
    const generator = page.getByRole('form', { name: 'Mehrere Termine vorschlagen' });

    // The server sends the original match + 4 weeks; the date picker must not
    // read 11.02.2027 as November 2.
    await expect(generator.getByLabel('Bis', { exact: true })).toHaveValue('11.02.2027');

    await generator.getByRole('textbox', { name: 'Uhrzeit (Sa)' }).fill('20:00');
    await generator.getByRole('button', { name: 'Generieren', exact: true }).click();

    await expect(
      page.getByRole('paragraph').filter({ hasText: /\d+ Termine hinzugefügt/ }),
    ).toBeVisible();
  });

  test('deleting the last date returns to Draft without a reload', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await markDocument(page);

    await editPage.deleteProposedDate(0);

    await expect(editPage.status).toHaveText('Status: Draft');
    await expect(
      page.getByRole('heading', { name: 'Generate proposed dates', exact: true, level: 2 }),
    ).toBeVisible();
    await expect(editPage.proposedDateTimeInput).toBeVisible();
    for (const heading of ['Sharing links', 'Proposed dates', 'Players', 'Votes by player']) {
      await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(0);
    }
    expect(await filledButtonNames(page)).toEqual(['Generate']);
    await expectSameDocument(page);
  });

  test('a single date after the last day of the 4-week window is refused at the field', async ({
    page,
  }) => {
    // The default match (14.01.2027): its window's last day is 11.02.2027.
    const { editPage } = await EditPage.createSession(page);

    await editPage.proposedDateTimeInput.fill('02/12/2027 08:00 pm');
    await editPage.addProposedDateButton.click();

    await expect(
      page
        .getByRole('alert')
        .filter({ hasText: 'Date must be at most 4 weeks after the original match' }),
    ).toBeVisible();
    await expect(editPage.proposedDateTimeInput).toHaveAccessibleDescription(
      'Date must be at most 4 weeks after the original match',
    );
    await expect(editPage.proposedDateTimeInput).toHaveAttribute('aria-invalid', 'true');
    await expect(editPage.status).toHaveText('Status: Draft');
    await expect(page).toBeAccessible();

    // The last day itself is still inside the window.
    await editPage.proposedDateTimeInput.fill('02/11/2027 08:00 pm');
    await editPage.addProposedDateButton.click();
    await expect(editPage.proposedDateRows).toHaveCount(1);
  });

  test('a single date before the half-year start is refused at the field', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page);
    // After the pinned today (20.12.2026), before the 14.01.2027 match's half-year.
    const error = 'Date must be in the second half of the season: 01/01/2027 or later';

    await editPage.proposedDateTimeInput.fill('12/30/2026 08:00 pm');
    await editPage.addProposedDateButton.click();

    await expect(page.getByRole('alert').filter({ hasText: error })).toBeVisible();
    await expect(editPage.proposedDateTimeInput).toHaveAccessibleDescription(error);
    await expect(editPage.proposedDateTimeInput).toHaveAttribute('aria-invalid', 'true');
    await expect(editPage.proposedDateRows).toHaveCount(0);
    await expect(page).toBeAccessible();
  });

  test.describe('on another day (test clock)', () => {
    // 07.12.2026 is the first half's last fixture Match; on 01.12.2026 it is not played yet.
    const LATE_IN_FIRST_HALF = { today: '2026-12-01T08:00:00Z', match: '07.12.2026' } as const;

    async function expectAddFormsGone(page: Page, editPage: EditPage): Promise<void> {
      await expect(page.getByRole('heading', { name: 'Generate proposed dates' })).toHaveCount(0);
      await expect(editPage.generateForm).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Add one date' })).toHaveCount(0);
      await expect(editPage.proposedDateTimeInput).toHaveCount(0);
      await expect(editPage.addProposedDateButton).toHaveCount(0);
    }

    test('on the last day of the 4-week window, a note replaces the add forms', async ({
      page,
    }) => {
      // The default match (14.01.2027), created on the pinned day: its window ends on 11.02.2027.
      const { editPage } = await EditPage.createSession(page);

      await setToday(page, '2027-02-11T08:00:00Z');
      await page.reload();

      await expect(editPage.status).toHaveText('Status: Draft');
      await expect(
        page.getByText(
          "The 4-week window after the original match ran until Th February 11 2027, so you can't add more dates.",
        ),
      ).toBeVisible();
      await expectAddFormsGone(page, editPage);
      await expect(page).toBeAccessible();
    });

    test('on the last day of the first half of the season, a note replaces the add forms', async ({
      page,
    }) => {
      // The 07.12.2026 match's window stops at the half-year end, 31.12.2026.
      const { editPage } = await EditPage.createSession(page, LATE_IN_FIRST_HALF);

      await setToday(page, '2026-12-31T08:00:00Z');
      await page.reload();

      await expect(editPage.status).toHaveText('Status: Draft');
      await expect(
        page.getByText(
          "The first half of the season ran until Th December 31 2026, so you can't add more dates.",
        ),
      ).toBeVisible();
      await expectAddFormsGone(page, editPage);
      await expect(page).toBeAccessible();
    });

    test('a single date after the half-year end is refused at the field', async ({ page }) => {
      const { editPage } = await EditPage.createSession(page, LATE_IN_FIRST_HALF);
      // 4 weeks after 07.12.2026 would be 04.01.2027, but the first half ends on 31.12.2026.
      const error = 'Date must be in the first half of the season: 12/31/2026 or earlier';

      await editPage.proposedDateTimeInput.fill('01/01/2027 08:00 pm');
      await editPage.addProposedDateButton.click();

      await expect(page.getByRole('alert').filter({ hasText: error })).toBeVisible();
      await expect(editPage.proposedDateTimeInput).toHaveAccessibleDescription(error);
      await expect(editPage.proposedDateTimeInput).toHaveAttribute('aria-invalid', 'true');
      await expect(editPage.proposedDateRows).toHaveCount(0);
      await expect(page).toBeAccessible();

      // The half-year's last day itself is still allowed.
      await editPage.proposedDateTimeInput.fill('12/31/2026 08:00 pm');
      await editPage.addProposedDateButton.click();
      await expect(editPage.proposedDateRows).toHaveCount(1);
    });
  });
});
