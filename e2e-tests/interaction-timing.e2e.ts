import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, JoinPage } from './pages';

/** Holds back every response for `glob` until the returned function is called. */
async function holdBack(page: Page, glob: string): Promise<() => void> {
  const released = Promise.withResolvers<undefined>();
  await page.route(glob, async (route) => {
    await released.promise;
    await route.fallback();
  });
  return () => {
    released.resolve(undefined);
  };
}

// An image in the page header: while it is missing, the page is usable but its load event has not fired.
const HEADER_IMAGE = '**/wordmark.svg';

test.describe('Acting faster than the page', () => {
  test('a Vote is saved when the Player leaves right after choosing', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.waitForLoadState('load');
    const voteUrl = page.url();

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await page.goto('/');

    // The Vote is sent while the page goes away, so it may arrive after the next page.
    await expect(async () => {
      await page.goto(voteUrl);
      await expect(joinPage.voteRadio('Yes')).toBeChecked({ timeout: 500 });
    }).toPass();
  });

  test('a Vote chosen before the script has loaded is saved', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    const releaseScript = await holdBack(page, '**/assets/js/main.js');
    await joinPage.join('Alice');

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    const saved = joinPage.waitForVoteSave();
    releaseScript();
    await saved;

    await expect(page.getByRole('status').filter({ hasText: 'Votes saved' })).toBeVisible();
    await page.reload();
    await expect(joinPage.voteRadio('Yes')).toBeChecked();
  });

  test('Delete and Copy work before the page has fully loaded', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const releaseImage = await holdBack(page, HEADER_IMAGE);
    await page.goto(session.editUrl, { waitUntil: 'domcontentloaded' });

    await editPage.deleteButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeVisible();
    await editPage.deleteCancelButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeHidden();

    await page.getByRole('button', { name: /^Copy/ }).first().click();
    await expect(editPage.clipboardStatus).toHaveText('Copied to clipboard');
    releaseImage();
  });

  test('the generator keeps a Venue chosen before the page has fully loaded', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await editPage.openAddDates();
    await editPage.generateVenueSelect.selectOption('2');
    await editPage.generateProposedDates([{ weekday: 6, time: '08:00 pm' }]);
    await expect(page.getByRole('paragraph').filter({ hasText: /\d+ dates? added/ })).toBeVisible();

    const releaseImage = await holdBack(page, HEADER_IMAGE);
    await page.goto(session.editUrl, { waitUntil: 'domcontentloaded' });
    await editPage.openAddDates();
    await editPage.generateVenueSelect.selectOption('3');
    releaseImage();

    // The remembered time shows that the prefill has run.
    await expect(editPage.generateTimeInput(5)).toHaveValue('08:00 pm');
    await expect(editPage.generateVenueSelect).toHaveValue('3');
  });

  test('the spinner goes away when the connection is lost during a change', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const connectionLost = Promise.withResolvers<undefined>();
    await page.route('**/refresh-clashes?*', async (route) => {
      await connectionLost.promise;
      await route.abort('internetdisconnected');
    });

    await page.getByRole('button', { name: 'Refresh schedule check' }).click();
    await expect(editPage.spinner).toBeVisible();
    connectionLost.resolve(undefined);

    await expect(editPage.spinner).toBeHidden();
    await expect(editPage.proposedDateRows).toHaveCount(1);
  });
});
