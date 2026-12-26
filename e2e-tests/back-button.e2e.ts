import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, StartPage } from './pages';

/** Marks the loaded document. The marker on `window` survives only while no page loads. */
async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    Object.assign(window, { samePage: true });
  });
}

/** Takes a history step and waits until it has loaded a new document from the server. */
async function stepWithPageLoad(page: Page, step: 'goBack' | 'goForward'): Promise<void> {
  await markDocument(page);
  await page[step]();
  await page.waitForFunction(() => !('samePage' in window));
}

/** Clicks the header logo, a link htmx follows without a page load: htmx pushed the entry. */
async function followLogoWithoutPageLoad(page: Page): Promise<StartPage> {
  const startPage = new StartPage(page);
  await markDocument(page);
  await startPage.logoLink.click();
  await expect(startPage.scrapeLink).toBeVisible();
  await expect(page).toHaveURL('/');
  expect(await page.evaluate(() => 'samePage' in window)).toBe(true);
  return startPage;
}

/** What only a full page has: a fragment brings no header, language choice or footer. */
async function expectFullPage(page: Page): Promise<void> {
  const startPage = new StartPage(page);
  await expect(startPage.logoLink).toBeVisible();
  await expect(startPage.languageNav('Language selection')).toBeVisible();
  await expect(startPage.contentinfo).toBeVisible();
}

test.describe('Back and forward', () => {
  test('on the Organizer page show the full page, as the server has it', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);
    await page.waitForLoadState('load');
    await editPage.sortBy('Availability');
    await expect(page).toHaveURL(/sort=availability/);
    const startPage = await followLogoWithoutPageLoad(page);

    await stepWithPageLoad(page, 'goBack');
    await expect(editPage.heading).toHaveText('Ostermundigen vs Thun');
    await expectFullPage(page);
    await expect(editPage.proposedDateRows).toHaveCount(2);
    await expect(editPage.sortRadio('Availability')).toBeChecked();

    await stepWithPageLoad(page, 'goBack');
    await expect(page).not.toHaveURL(/sort=availability/);
    await expect(editPage.sortRadio('Date')).toBeChecked();
    await expectFullPage(page);

    await stepWithPageLoad(page, 'goForward');
    await expect(page).toHaveURL(/sort=availability/);
    await expect(editPage.sortRadio('Availability')).toBeChecked();
    await expectFullPage(page);

    await stepWithPageLoad(page, 'goForward');
    await expect(startPage.scrapeLink).toBeVisible();
    await expectFullPage(page);
  });

  test('on the join page show the full page with the saved Vote', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await joinPage.castVote(0, 'Yes');
    const startPage = await followLogoWithoutPageLoad(page);

    await stepWithPageLoad(page, 'goBack');
    await expect(joinPage.heading).toHaveText('Ostermundigen vs Thun');
    await expect(joinPage.voteHeading).toBeVisible();
    await expect(joinPage.voteRadio('Yes')).toBeChecked();
    await expectFullPage(page);

    await stepWithPageLoad(page, 'goForward');
    await expect(startPage.scrapeLink).toBeVisible();
    await expectFullPage(page);
  });

  test('Forward while the page of the Back step still loads shows the page the address names', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await page.waitForLoadState('load');
    const startPage = await followLogoWithoutPageLoad(page);
    // htmx starts at `DOMContentLoaded`, which waits for this script.
    const released = Promise.withResolvers<undefined>();
    await page.route('**/assets/js/main.js', async (route) => {
      await released.promise;
      await route.fallback();
    });
    await page.goBack({ waitUntil: 'commit' });
    await expect(editPage.heading).toHaveText('Ostermundigen vs Thun');

    await page.goForward({ waitUntil: 'commit' });
    released.resolve(undefined);

    await expect(page).toHaveURL('/');
    await expect(startPage.scrapeLink).toBeVisible();

    // Once the page has loaded, a step loads it once: htmx does it alone.
    await page.waitForLoadState('load');
    const pageLoads: string[] = [];
    page.on('request', (request) => {
      if (request.isNavigationRequest()) pageLoads.push(request.url());
    });
    await stepWithPageLoad(page, 'goBack');
    await expect(editPage.heading).toHaveText('Ostermundigen vs Thun');
    await page.waitForLoadState('load');
    expect(pageLoads).toHaveLength(1);
  });
});
