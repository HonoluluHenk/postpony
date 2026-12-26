import { expectNoOverlap } from './box-of';
import { expect, test } from './fixtures';
import { E2E_VERSION_LABEL } from './fixed-version';
import { EditPage, StartPage } from './pages';

/** The slice of the page's vendored htmx global the tests call inside `page.evaluate`. */
declare const htmx: {
  ajax(verb: 'GET' | 'POST', path: string, context: { target: string }): Promise<void>;
};

test.describe('Error Handling', () => {
  test('should show 404 error page for non-existent session', async ({ page }) => {
    const response = await page.goto('/edit/non-existent-id');
    expect(response?.status()).toBe(404);

    await expect(page.getByRole('heading', { name: 'Error', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading')).toHaveCount(1);
    await expect(page.getByRole('alert')).toContainText('Session not found');
    const returnLink = page.getByRole('link', { name: 'Return to home' });
    await expect(returnLink).toBeVisible();
    // The error came with the page, so it takes its own room.
    await expectNoOverlap(page.getByRole('alert'), returnLink);

    // A screenshot of an error names its build.
    const site = new StartPage(page);
    await expect(site.headerVersion).toHaveText(E2E_VERSION_LABEL);
    await expect(site.footerVersionLink).toHaveText(E2E_VERSION_LABEL);
  });

  test('should show validation error for a scrape submission without match details', async ({
    page,
  }) => {
    // We use a direct request to avoid HTMX/Playwright interaction complexities for this specific edge case
    const response = await page.request.post('/create/scrape/match', {
      form: { teamName: 'Ostermundigen' },
      // Raw requests send no Accept-Language; pick English explicitly so the
      // asserted message is deterministic regardless of the default locale.
      headers: { Accept: 'text/html', 'Accept-Language': 'en-US' },
    });

    expect(response.status()).toBe(400);
    const html = await response.text();
    expect(html).toContain('Missing required parameter: match');
    expect(html).toContain('error');
  });

  test('should show a retryable inline error when a wizard scrape fails (boosted flow)', async ({
    page,
  }) => {
    await page.goto('/create/scrape');
    await expect(page.getByRole('heading', { name: 'Choose your league', level: 1 })).toBeVisible();

    // Rewrite the boosted groups request so the server-side fixture read hits the
    // e2e error marker. Browser-level interception only; the scrape happens on the
    // server, so the marker rides in through the forwarded championship parameter.
    await page.route(
      (url) => url.pathname === '/create/scrape/groups',
      async (route) => {
        const url = new URL(route.request().url());
        url.searchParams.set('championship', 'E2E_ERROR');
        await route.continue({ url: url.toString() });
      },
    );

    await page.getByRole('link', { name: 'MTTV 2026/27', exact: true }).click();

    // The boosted swap replaces the wizard step in place with the error shell.
    await expect(
      page.getByRole('heading', { name: 'Find your match (click-tt.ch)', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toContainText(
      'click-tt.ch is currently reporting an error.',
    );
    await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back' })).toBeVisible();

    await expect(page).toBeAccessible();
  });

  test('should show HTMX error for invalid updates in edit page', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page);

    // Send the request through the page's own htmx, so htmx handles the error answer.
    await page.evaluate(() => {
      void htmx.ajax('POST', '/edit/invalid-id/players', { target: '#main-content' });
    });

    await expect(page.getByRole('alert')).toHaveText('Session not found');
    // The swap target keeps the Draft page: its add-date form is still there.
    await expect(page.getByRole('main').getByLabel('Date & time', { exact: true })).toBeVisible();
    await expect(editPage.heading).toHaveText('Ostermundigen vs Thun');
    await expect(page).toBeAccessible();
  });

  test('error page should be accessible', async ({ page }) => {
    await page.goto('/edit/non-existent-id');
    await expect(page).toBeAccessible();
  });
});
