import { expect, test } from './fixtures';
import { E2E_COMMIT, E2E_VERSION_LABEL } from './fixed-version';
import { StartPage } from './pages';
import { waitForIdle } from './wait-for-idle';

test.describe('Start Page', () => {
  let startPage: StartPage;

  test.beforeEach(async ({ page }) => {
    startPage = await new StartPage(page).goto();
  });

  test('says in one line what the app does', async ({ page }) => {
    await expect(page.getByRole('heading')).toHaveCount(1);
    await expect(startPage.heading).toHaveText(
      'Find a date both teams can make for your postponed match.',
    );
    // The logo carries the product name; no heading repeats it.
    await expect(page.getByRole('heading', { name: /PostPony/ })).toHaveCount(0);
  });

  test('should display the main action links', async ({ page }) => {
    // These navigate, so they must be links (not buttons) for correct semantics.
    // The scrape wizard is the single creation path; the edit path was removed —
    // an edit page is only reachable via the created postponement's edit link.
    await expect(startPage.scrapeLink).toHaveAttribute('href', '/create/scrape');
    // A single action needs no navigation landmark of its own.
    await expect(
      page.getByRole('navigation').getByRole('link', { name: 'Find your match (click-tt.ch)' }),
    ).toHaveCount(0);
    await expect(page.getByRole('link', { name: /edit an existing postponement/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /create a new postponement/i })).toHaveCount(0);
  });

  test("boosted navigation brings each page's own title and a single main", async ({ page }) => {
    await startPage.scrapeLink.click();

    await expect(startPage.heading).toHaveText('Choose your league');
    await expect(page).toHaveTitle('Choose your league');

    await page.getByRole('link', { name: 'MTTV 2026/27' }).click();

    await expect(startPage.heading).toHaveText('Choose your group');
    await expect(startPage.main).toHaveCount(1);

    await startPage.logoLink.click();

    await expect(startPage.heading).toHaveText(
      'Find a date both teams can make for your postponed match.',
    );
    await expect(startPage.main).toHaveCount(1);
  });

  test('names the running build in header and footer, also after a boosted navigation', async () => {
    await expect(startPage.headerVersion).toHaveText(E2E_VERSION_LABEL);
    await expect(startPage.footerVersionLink).toHaveText(E2E_VERSION_LABEL);

    await startPage.scrapeLink.click();
    await expect(startPage.heading).toHaveText('Choose your league');

    await expect(startPage.headerVersion).toHaveText(E2E_VERSION_LABEL);
    await expect(startPage.footerVersionLink).toHaveText(E2E_VERSION_LABEL);
  });

  test('links the version in the footer to its commit on GitHub', async () => {
    await expect(startPage.footerVersionLink).toHaveAccessibleName(
      `${E2E_VERSION_LABEL} on GitHub`,
    );
    // Tests run offline: read the address instead of following the link.
    await expect(startPage.footerVersionLink).toHaveAttribute(
      'href',
      `https://github.com/HonoluluHenk/postpony/commit/${E2E_COMMIT}`,
    );
  });

  test('should render an accessible, initially-hidden loading overlay', async () => {
    await expect(startPage.spinner).toHaveAttribute('role', 'status');
    await expect(startPage.spinner).toHaveAttribute('aria-hidden', 'true');
    await expect(startPage.spinner).toBeHidden();
  });

  test('should have a favicon', async ({ page }) => {
    await expect(startPage.favicon).toHaveAttribute('href', '/assets/logos/favicon.svg');

    const response = await page.request.get('/assets/logos/favicon.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
  });

  test('should display the brand logo linking home', async ({ page }) => {
    await expect(startPage.logoLink).toHaveAttribute('href', '/');
    await expect(startPage.logoImage).toBeVisible();

    const response = await page.request.get('/assets/logos/wordmark.svg');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
  });

  test('client-side spec files are not fetchable', async ({ page }) => {
    const response = await page.request.get('/assets/js/spinner-module.spec.js');
    expect(response.status()).toBe(404);
  });

  test('accessibility landmarks check', async ({ page }) => {
    // 1. Check for main landmark
    await expect(startPage.main).toBeVisible();

    // 2. Check for unique H1
    await expect(startPage.banner.getByRole('heading', { level: 1 })).toHaveCount(1);

    // 3. Header and Footer landmarks
    await expect(startPage.banner).toBeVisible();
    await expect(startPage.contentinfo).toBeVisible();

    await expect(page).toBeAccessible();
    await waitForIdle(page);
    await expect(page).toHaveScreenshot('start.png', { fullPage: true });
  });
});
