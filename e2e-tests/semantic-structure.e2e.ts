import { expect, test } from './fixtures';
import { EditPage, JoinPage, ScrapePage, StartPage } from './pages';
import {
  expectAllIconsHidden,
  expectNoRequiredRadios,
  expectNoSkippedHeadings,
} from './semantic-asserts';

/**
 * Semantic-structure regression net (spec: .scratch/semantic-html-fixes/).
 * Pins the WCAG 2.2 AA template fixes from tickets 01–06: every decorative
 * icon hidden, a clean heading outline, no false aria-required, and a
 * consistent error-container live region — on every route.
 */

test.describe('Semantic structure', () => {
  test('start page', async ({page}) => {
    await new StartPage(page)
      .goto();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('scrape page (league selection)', async ({page}) => {
    await page.goto('/create/scrape');

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('edit page (organizer)', async ({page}) => {
    await EditPage.createSession(page, ['2027-01-14T20:00']);

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('edit page with votes', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-11T20:00', '2027-01-26T18:30']);

    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);
    await joinPage.join('HomeVoter');
    await joinPage.castVote(0, 'Yes');
    await joinPage.castVote(1, 'No');

    await joinPage.goto(session.awayHref);
    await joinPage.join('AwayVoter');
    await joinPage.castVote(0, 'No');
    await joinPage.castVote(1, 'Yes');

    await editPage.goto(session.editUrl);

    // The redesigned rail renders inline vote dots per date; the outline must
    // not skip a level and every decorative icon stays hidden.
    await expect(editPage.proposedDateRows.nth(0)
      .locator('.vote-dots'))
      .toBeVisible();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('join page', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);
    await expect(joinPage.heading)
      .toBeVisible();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expectNoRequiredRadios(page);
    await expect(page)
      .toBeAccessible();
  });

  test('vote page', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);
    await joinPage.join('Voter');

    await expect(joinPage.voteSummarySection())
      .toBeVisible();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('scrape flow (league → group → team → meetings)', async ({page}) => {
    const scrapePage = await new ScrapePage(page)
      .goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');

    await expect(scrapePage.matchesHeading)
      .toBeVisible();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });

  test('error page', async ({page}) => {
    await page.goto('/edit/non-existent-id');
    await expect(page.getByRole('heading', {name: 'Error', level: 1}))
      .toBeVisible();

    await expectNoSkippedHeadings(page);
    await expectAllIconsHidden(page);
    await expect(page)
      .toBeAccessible();
  });
});
