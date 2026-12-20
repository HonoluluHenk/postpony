import { expect, test } from './fixtures';
import { EditPage, JoinPage, StartPage } from './pages';

test.describe('Localization', () => {
  test('should switch language via the header dropdown', async ({page}) => {
    const startPage = await new StartPage(page)
      .goto();

    // Check default English (Playwright sends Accept-Language: en-US)
    await expect(startPage.heading)
      .toContainText('Find a date both teams can make for your postponed match.');

    // The dropdown lists all four locales, each with its language-country flag.
    await expect(page.locator('#language-select option'))
      .toHaveCount(4);
    await expect(page.locator('#language-select option[value="de-CH"]'))
      .toContainText('🇩🇪');
    await expect(page.locator('#language-select option[value="fr-CH"]'))
      .toContainText('🇫🇷');
    await expect(page.locator('#language-select option[value="it-CH"]'))
      .toContainText('🇮🇹');
    await expect(page.locator('#language-select option[value="en-US"]'))
      .toContainText('🇬🇧');

    // Switch to German
    await startPage.switchLanguage('de-CH');

    // Verify German text
    await expect(startPage.heading)
      .toContainText('Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.');

    // Switch back to English
    await startPage.switchLanguage('en-US');

    // Verify English text
    await expect(startPage.heading)
      .toContainText('Find a date both teams can make for your postponed match.');

    await expect(page)
      .toBeAccessible();
  });

  test('should fall back to English text for fr-CH and it-CH until translations land', async ({page}) => {
    const startPage = await new StartPage(page)
      .goto();

    await startPage.switchLanguage('fr-CH');
    await expect(startPage.heading)
      .toContainText('Find a date both teams can make for your postponed match.');

    await startPage.switchLanguage('it-CH');
    await expect(startPage.heading)
      .toContainText('Find a date both teams can make for your postponed match.');
  });

  test('should persist language via query parameter and cookie', async ({page}) => {
    // Navigate with query parameter
    const startPage = new StartPage(page);
    await page.goto('/?lang=de-CH');

    await expect(startPage.heading)
      .toContainText('Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.');

    // Navigate to another page, language should persist (via cookie)
    await page.goto('/create/scrape');
    await expect(page.getByRole('heading', {level: 1}))
      .toContainText('Wähle deine Liga');

    await expect(page)
      .toBeAccessible();
  });

  test('should persist language in localStorage', async ({page}) => {
    const startPage = await new StartPage(page)
      .goto();

    // Switch to German
    await startPage.switchLanguage('de-CH');

    // Wait for the language-switch navigation to settle before touching the page.
    await expect(startPage.heading)
      .toContainText('Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.');

    // Check localStorage
    const storedLang = await page.evaluate(() => localStorage.getItem('lang'));
    expect(storedLang)
      .toBe('de-CH');

    // Clear cookies but keep localStorage
    await page.context()
      .clearCookies();

    // Reload page - it should redirect to /?lang=de-CH because of localStorage sync
    await startPage.goto();
    await expect(startPage.heading)
      .toContainText('Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt.');

    await expect(page)
      .toBeAccessible();
  });

  test('should preserve query parameters when switching language on join page', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2026-03-05T20:00']);

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);

    // Verify the join page loaded successfully with token present
    await expect(joinPage.heading)
      .toBeVisible();

    // Switch to German
    await joinPage.switchLanguage('de-CH');

    // Token must be preserved — page should still show the join form (not error page)
    const germanHeading = page.getByRole('heading', {name: 'Der Verschiebung beitreten', level: 1});
    await expect(germanHeading)
      .toBeVisible();

    // Switch back to English
    await joinPage.switchLanguage('en-US');
    await expect(joinPage.heading)
      .toBeVisible();
  });
});
