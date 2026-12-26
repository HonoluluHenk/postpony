import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';

const DATES = ['2027-01-14T20:00', '2027-01-15T20:00'] as const;

/** Makes the open page one of an older build: its next htmx request names that build. */
async function pretendOlderBuild(page: Page): Promise<void> {
  await page.route(
    (url) => /^\/(edit|opponent)\//.test(url.pathname),
    (route) => {
      const headers = route.request().headers();
      return headers['hx-request'] === undefined
        ? route.fallback()
        : route.continue({ headers: { ...headers, 'postpony-build': 'older' } });
    },
  );
}

test.describe('A tab that was open during a deploy', () => {
  test('a new sort order loads the whole page, in that order', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await pretendOlderBuild(page);

    const loaded = page.waitForEvent('load');
    await opponentPage.sortBy('Availability');
    await loaded;

    await expect(page).toHaveURL(/sort=availability/);
    await expect(opponentPage.sortRadio('Availability')).toBeChecked();
    await expect(page.getByText('How it works')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  });

  test('a change is saved, then the page reloads', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, DATES);
    await pretendOlderBuild(page);

    const loaded = page.waitForEvent('load');
    await editPage.hideButton(0).click();
    await loaded;

    await expect(editPage.showButton(0)).toBeVisible();
  });
});
