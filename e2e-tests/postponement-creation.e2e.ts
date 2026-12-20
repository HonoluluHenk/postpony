import { expect, test } from './fixtures';
import { EditPage, ScrapePage, StartPage } from './pages';
import { waitForIdle } from './wait-for-idle';

test.describe('Postponement Creation', () => {
  let startPage: StartPage;

  test.beforeEach(async ({page}) => {
    startPage = await new StartPage(page)
      .goto();
  });

  test('scrapes a Match, mints a Postponement, and lands on its edit page', async ({page}) => {
    // 1. The start page offers the scrape wizard as the single creation path.
    await expect(startPage.scrapeLink)
      .toBeVisible();

    // 2. Drive the wizard: leagues → groups → teams → matches.
    const scrapePage = await new ScrapePage(page)
      .goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();

    // 3. Select a match whose Planning Window is still open (Ostermundigen
    // hosts Thun): a Postponement is minted and we land on its edit page.
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('14.01.2027')
        .click(),
    ]);
    const editPage = new EditPage(page);

    // 4. The name is derived from the scraped match details in the creator's locale.
    await expect(editPage.heading)
      .toHaveText('Ostermundigen vs Thun');
    // click-tt has no time for it yet (00:00): the date alone, no made-up midnight.
    await expect(page.getByText('Th January 14 2027', {exact: true}))
      .toBeVisible();
    // The single date starts at the match's day; the time is the organizer's to add.
    await expect(editPage.proposedDateTimeInput)
      .toHaveValue('01/14/2027');

    // 5. Verify the bookmark hint is displayed.
    await expect(editPage.bookmarkReminder)
      .toBeVisible();

    // 6. Verify the status; sharing links wait for the first Proposed Date.
    await expect(editPage.status)
      .toContainText('Draft');
    await expect(page.getByRole('heading', {name: 'Sharing links', exact: true, level: 2}))
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('should pass accessibility on start, scrape, and edit pages', async ({page}) => {
    // Start page
    await expect(page)
      .toBeAccessible();

    // Scrape wizard (league selection)
    const scrapePage = await new ScrapePage(page)
      .goto();
    await expect(scrapePage.heading)
      .toBeVisible();
    // One page title: the step's h1 is not repeated in the content.
    await expect(page.getByRole('heading'))
      .toHaveCount(1);
    await expect(page)
      .toBeAccessible();
    await waitForIdle(page);
    await expect(page)
      .toHaveScreenshot('scrape-leagues.png', {fullPage: true});

    // Drill down and mint, then check the Edit page.
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('29.08.2026')
        .click(),
    ]);
    const editPage = new EditPage(page);
    await expect(editPage.heading)
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
  });
});
