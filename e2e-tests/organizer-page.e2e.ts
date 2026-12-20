import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import { expectNoSkippedHeadings } from './semantic-asserts';
import { setViewport } from './viewports';
import { waitForIdle } from './wait-for-idle';

// Mirrors `PostponementStatus` in src/lib/models.ts (the e2e suite cannot import from src/).
type PostponementStatus = 'Draft' | 'Voting' | 'Confirmed';

const MATCHUP = 'Ostermundigen vs Thun';
// Confirmed labels it, since the confirmed date above uses the same format.
const ORIGINAL_DATE = /^(Originally )?Th January 14 \d{1,2}:\d{2}\s?[AP]M 2027$/;
// A week after the original match, so the two date lines differ.
const CONFIRMED_DATE = 'Th January 21 8:00 PM 2027';

async function box(locator: Locator): Promise<{ x: number; y: number; height: number }> {
  const found = await locator.boundingBox();
  if (found === null) {
    throw new Error('expected a visible element');
  }
  return found;
}

/**
 * The single-column Organizer page at the current viewport: the match-up is
 * the only h1, date and status sit beneath it, the bookmark reminder follows,
 * the sections stack in one column, and nothing scrolls sideways.
 */
async function expectSingleColumnPage(page: Page, editPage: EditPage, status: PostponementStatus): Promise<void> {
  // Confirmed leads with the result: the confirmed date is the h1, the match-up the line beneath.
  await expect(editPage.heading)
    .toHaveText(status === 'Confirmed' ? CONFIRMED_DATE : MATCHUP);
  if (status === 'Confirmed') {
    const matchUp = page.getByText(MATCHUP, {exact: true});
    expect((await box(matchUp)).y)
      .toBeGreaterThanOrEqual((await box(editPage.heading)).y + (await box(editPage.heading)).height - 1);
  }
  const date = page.getByText(ORIGINAL_DATE);
  await expect(date)
    .toBeVisible();
  await expect(editPage.status)
    .toHaveText(`Status: ${status}`);
  await expect(editPage.bookmarkReminder)
    .toBeVisible();
  await expect(editPage.bookmarkCopyButton)
    .toBeVisible();

  const heading = await box(editPage.heading);
  const dateBox = await box(date);
  const statusBox = await box(editPage.status);
  const reminder = await box(editPage.bookmarkReminder);
  expect(dateBox.y)
    .toBeGreaterThanOrEqual(heading.y + heading.height - 1);
  expect(statusBox.y)
    .toBeGreaterThanOrEqual(heading.y + heading.height - 1);
  expect(reminder.y)
    .toBeGreaterThan(dateBox.y);

  // One column: every section starts at the same left edge, each below the last.
  // Draft has nothing that needs a date: only the two add forms.
  const sections = status === 'Draft'
                   ? [
      page.getByRole('heading', {name: 'Generate proposed dates', exact: true, level: 2}),
      page.getByRole('heading', {name: 'Add one date', exact: true, level: 2}),
    ]
                   : [
      page.getByRole('heading', {name: 'Sharing links', exact: true, level: 2}),
      // Confirmed: the other dates are history in a closed disclosure.
      status === 'Confirmed'
      ? editPage.otherProposedDates
      : page.getByRole('heading', {name: 'Proposed dates', exact: true, level: 2}),
      // The closed disclosures; their h2 sits after the disclosure chevron.
      editPage.votesByPlayer,
      // Confirmed has no "Players": "Votes by player" names everyone.
      ...(status === 'Confirmed' ? [] : [editPage.playersDisclosure]),
    ];
  const boxes = await Promise.all(sections.map(box));
  for (const [index, current] of boxes.entries()) {
    expect(Math.abs(current.x - heading.x))
      .toBeLessThanOrEqual(1);
    if (index > 0) {
      expect(current.y)
        .toBeGreaterThan((boxes[index - 1] ?? current).y);
    }
  }

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true);
  await expectNoSkippedHeadings(page);
}

async function expectAtBothWidths(
  page: Page,
  editPage: EditPage,
  status: PostponementStatus,
  baseline: string,
): Promise<void> {
  for (const width of ['phone', 'desktop'] as const) {
    await setViewport(page, width);
    // Reload so the page renders at this width as on a real visit.
    await page.reload();
    await expectSingleColumnPage(page, editPage, status);
    await waitForIdle(page);
    await expect(page)
      // The server fills From (today) and To (from today or the original date): mask them so the baseline holds over time.
      .toHaveScreenshot(`${baseline}-${width}.png`, {fullPage: true, mask: [editPage.fromDateInput, editPage.toDateInput]});
  }
  await expect(page)
    .toBeAccessible();
}

test.describe('Organizer page: one column', () => {
  test('Draft', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    await expectAtBothWidths(page, editPage, 'Draft', 'organizer-draft');
  });

  test('Voting', async ({page}) => {
    const {editPage} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    await expectAtBothWidths(page, editPage, 'Voting', 'organizer-voting');
  });

  test('Confirmed, reached by an HTMX update that also re-renders the page head', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2027-01-21T20:00', '2027-01-28T20:00']);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);

    await editPage.confirmDate(0);

    // No reload: the status beneath the title follows the swap.
    await expect(editPage.status)
      .toHaveText('Status: Confirmed');
    await expect(editPage.bookmarkReminder)
      .toBeVisible();
    await expectAtBothWidths(page, editPage, 'Confirmed', 'organizer-confirmed');
  });
});
