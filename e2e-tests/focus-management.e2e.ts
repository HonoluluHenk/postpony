import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage, StartPage } from './pages';
import { setToday } from './test-clock';
import { setViewport } from './viewports';

/** Asserts that keyboard focus paints a ring on the left and the right of the control. */
async function expectFocusRingOnBothSides(page: Page, control: Locator): Promise<void> {
  // A key press puts the page in keyboard modality, so :focus-visible applies.
  await page.keyboard.press('Tab');
  await control.focus();
  const box = await control.boundingBox();
  if (!box) {
    throw new Error('control has no bounding box');
  }
  // The 8 px beside the control, at half its height: where the ring is painted.
  const strip = (x: number): Promise<unknown> =>
    page.screenshot({ clip: { x, y: box.y + box.height / 2, width: 8, height: 2 } });
  const [leftX, rightX] = [box.x - 8, box.x + box.width];

  const focusedLeft = await strip(leftX);
  const focusedRight = await strip(rightX);
  await control.blur();

  expect(focusedLeft).not.toEqual(await strip(leftX));
  expect(focusedRight).not.toEqual(await strip(rightX));
}

/** Sorts with the arrow keys on a scrolled page: focus stays on the chosen option, the page where it is. */
async function expectFocusStaysOnChosenSortOption(
  page: Page,
  captainPage: EditPage | OpponentPage,
): Promise<void> {
  const [date, availability] = [
    captainPage.sortRadio('Date'),
    captainPage.sortRadio('Availability'),
  ];
  const notPlayable = captainPage.groupHeads.filter({ hasText: 'Not playable' });
  await date.focus();
  await captainPage.sortControl.evaluate((control) => {
    control.scrollIntoView({ block: 'center' });
  });
  const scrollYBefore = await page.evaluate(() => window.scrollY);
  expect(scrollYBefore).toBeGreaterThan(0);

  await page.keyboard.press('ArrowRight');

  // The group heads show that the new order has loaded.
  await expect(notPlayable).toHaveCount(1);
  await expect(availability).toBeChecked();
  await expect(availability).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollYBefore);

  await page.keyboard.press('ArrowLeft');

  await expect(notPlayable).toHaveCount(0);
  await expect(date).toBeChecked();
  await expect(date).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollYBefore);
}

// Enough dates for a page that still scrolls when they are sorted by availability.
const DATES_TO_SORT = [
  '2027-01-14T20:00',
  '2027-01-15T18:00',
  '2027-01-21T20:00',
  '2027-01-22T18:00',
  '2027-01-28T20:00',
] as const;

test.describe('Focus management after HTMX swaps', () => {
  test('should keep focus on "Add player" after adding a player', async ({ page }) => {
    // Players are listed once a Proposed Date exists.
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await editPage.addPlayer('Alice');

    // The whole edit grid swaps; focus returns to the button by its id.
    await expect(editPage.playerItem('Alice')).toBeVisible();
    await expect(editPage.addPlayerButton()).toBeFocused();
  });

  test('should keep focus on the add-date form after adding a proposed date', async ({ page }) => {
    const editPage = new EditPage(page);
    await EditPage.createSession(page);
    await editPage.addProposedDate('2027-01-14T20:00');

    await expect(editPage.addProposedDateButton).toBeFocused();
    await expect(page).toBeAccessible();
  });

  test('should move focus to the page title after boosted navigation', async ({ page }) => {
    // The start page's button loads the wizard in full; wizard steps after it are boosted.
    await page.goto('/create/scrape');
    await page.getByRole('link', { name: 'MTTV 2026/27' }).click();

    await expect(page.getByRole('heading', { name: 'Choose your group', level: 1 })).toBeFocused();
    await expect(page).toBeAccessible();
  });

  test('should move focus to the page title when the two pages have no part in common', async ({
    page,
  }) => {
    await EditPage.createSession(page);
    const startPage = new StartPage(page);

    await startPage.logoLink.click();

    await expect(startPage.scrapeLink).toBeVisible();
    await expect(startPage.heading).toBeFocused();
  });

  test('should keep focus on the Hide/Show button after toggling', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);

    await editPage.toggleVotable(1);

    await expect(editPage.showButton(1)).toBeFocused();
    await expect(page).toBeAccessible();
  });

  test('should close the popup and keep focus on the chip when an update replaces it', async ({
    page,
  }) => {
    // Thun plays Bern on that day at 1:00 PM.
    const { editPage } = await EditPage.createSession(page, ['2027-01-30T12:00']);
    const refreshButton = page.getByRole('button', { name: 'Refresh schedule check' });
    // A new Check Time on the button shows that the update has arrived.
    await setToday(page, '2026-12-22T13:05:00Z');
    // Hold the re-check back until the chip is open.
    const chipOpened = Promise.withResolvers<undefined>();
    await page.route('**/refresh-clashes?*', async (route) => {
      await chipOpened.promise;
      await route.fallback();
    });

    await refreshButton.click();
    await editPage.scheduleChip(0).press('Enter');
    await expect(editPage.popupMatches(0)).toHaveText(['1:00 PM vs Bern']);
    chipOpened.resolve(undefined);

    await expect(refreshButton).toHaveAccessibleDescription(/Last checked: Tu December 22/);
    await expect(editPage.popupMatches(0)).toHaveCount(0);
    await expect(editPage.scheduleChip(0)).toBeFocused();
  });

  test('should move focus to the confirmed date (the page h1) after confirming a date', async ({
    page,
  }) => {
    const { editPage, session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);

    // The opponent captain accepts the second date before the
    // organizer confirms it.
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(1);

    await editPage.goto(session.editUrl);
    await editPage.confirmDate(1);

    // Confirming locks the session, so the per-row confirm controls are gone;
    // focus lands on the result, the confirmed date as the h1, rather than <body>.
    await expect(editPage.heading).toBeFocused();
    await expect(editPage.heading).toHaveText('Sa January 16 6:00 PM 2027');
    await expect(page).toBeAccessible();
  });

  test('should move focus to the section heading after deleting a row', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);

    await editPage.deleteProposedDate(1);

    // Deleting removes the row and its control, so focus falls back to the
    // section heading (the rail h2) rather than <body>.
    await expect(page.locator('#proposed-dates-management h2')).toBeFocused();
  });

  test('should keep focus on the chosen sort option on the Organizer page', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    const { editPage } = await EditPage.createSession(page, DATES_TO_SORT);

    await expectFocusStaysOnChosenSortOption(page, editPage);
  });

  test('should keep focus on the chosen sort option on the Opponent Captain page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    const { session } = await EditPage.createSession(page, DATES_TO_SORT);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

    await expectFocusStaysOnChosenSortOption(page, opponentPage);
  });

  for (const viewport of ['phone', 'desktop'] as const) {
    test(`should show the whole focus ring at the content edge (${viewport})`, async ({ page }) => {
      await setViewport(page, viewport);
      const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
      const refreshButton = page.getByRole('button', { name: 'Refresh schedule check' });
      await expectFocusRingOnBothSides(page, refreshButton);

      await new OpponentPage(page).goto(session.opponentCaptainHref);
      await expectFocusRingOnBothSides(page, refreshButton);
    });
  }

  test('should not scroll the page when hiding a date', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-15T18:00',
      '2027-01-16T18:00',
      '2027-01-17T18:00',
      '2027-01-18T18:00',
    ]);

    const lastRow = editPage.proposedDateRows.nth(4);
    await lastRow.scrollIntoViewIfNeeded();
    const scrollYBefore = await page.evaluate(() => window.scrollY);
    expect(scrollYBefore).toBeGreaterThan(0);

    await editPage.toggleVotable(4);

    await expect(editPage.showButton(4)).toBeFocused();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollYBefore);
  });
});
