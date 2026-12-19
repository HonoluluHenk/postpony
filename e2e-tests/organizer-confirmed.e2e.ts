import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport } from './viewports';

const MATCHUP = 'Ostermundigen vs Thun';
const CONFIRMED_DATE = 'Sa October 10 6:00 PM 2026';

test.describe('Organizer page: Confirmed', () => {
  test('confirming leads with the date, offers the calendar, and Reopen returns to Voting', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2026-10-10T18:00', '2026-10-17T18:00']);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);

    await editPage.confirmDate(0);

    // The result is the h1 and takes the focus; the match-up sits beneath it.
    await expect(editPage.heading)
      .toHaveText(CONFIRMED_DATE);
    await expect(editPage.heading)
      .toBeFocused();
    await expect(page.getByText(MATCHUP, {exact: true}))
      .toBeVisible();
    // Two dates in the head: the original one says so.
    await expect(page.getByText(/^Originally Th January 14 /))
      .toBeVisible();
    // The own team's votes on the result sit right under it; the other dates' dots stay in the closed section.
    await expect(page.getByText(/^\d+\/\d+ voted$/)
      .filter({visible: true}))
      .toHaveCount(1);
    await expect(editPage.clipboardStatus)
      .toHaveText('Date confirmed');

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      // Calendar export is the one filled button; Reopen is secondary.
      await expect(editPage.exportCalendarLink)
        .toBeVisible();
      await expect(editPage.reopenButton())
        .toBeVisible();
      expect(await filledButtonNames(page))
        .toEqual([expect.stringContaining('Export as calendar (.ics)')]);
    }

    // The other date and the votes are history in closed sections; the confirmed date is not repeated.
    await expect(editPage.otherProposedDates)
      .not
      .toHaveAttribute('open');
    await expect(editPage.votesByPlayer)
      .not
      .toHaveAttribute('open');
    await editPage.openDisclosure(editPage.otherProposedDates);
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);
    await expect(editPage.proposedDateRows.getByRole('heading', {level: 4}))
      .toHaveText('Sa, Oct 17, 2026, 6:00 PM');
    // History is read-only: no Hide/Show, no Delete, and it reads final ("not accepted", no "yet").
    await expect(editPage.proposedDateRows.getByRole('button', {name: /^(Hide|Show|Delete)\b/}))
      .toHaveCount(0);
    await expect(editPage.proposedDateRows.getByText('Opponent captain: not accepted', {exact: true}))
      .toBeVisible();

    // No "Players" section: "Votes by player" already names everyone, and players can't be added.
    await expect(editPage.playersDisclosure)
      .toHaveCount(0);
    await expect(page.getByLabel('New player name'))
      .toHaveCount(0);

    // The calendar gets the result only.
    const ics = await (await page.request.get(await editPage.exportCalendarLink.getAttribute('href') ?? '')).text();
    expect(ics.match(/BEGIN:VEVENT/g))
      .toHaveLength(1);
    expect(ics)
      .toContain('DTSTART;TZID=Europe/Zurich:20261010T180000');
    expect(ics)
      .toContain('STATUS:CONFIRMED');

    // No way to add dates while Confirmed.
    await expect(editPage.addDatesButton)
      .toHaveCount(0);
    await expect(editPage.proposedDateTimeInput)
      .toHaveCount(0);
    await expect(editPage.generateForm)
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();

    await editPage.reopen();

    // Back in Voting: the match-up is the title again, the page says it was reopened.
    await expect(editPage.status)
      .toHaveText('Status: Voting');
    await expect(editPage.heading)
      .toHaveText(MATCHUP);
    await expect(editPage.reopenedCountNote())
      .toHaveText('Reopened 1 time(s)');
    await expect(editPage.clipboardStatus)
      .toHaveText('Postponement reopened');
    await expect(page.getByRole('heading', {name: 'Proposed dates', exact: true, level: 2}))
      .toBeVisible();
    await expect(editPage.addDatesButton)
      .toBeVisible();
    await expect(editPage.proposedDateRows)
      .toHaveCount(2);
    await expect(editPage.reopenButton())
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });
});
