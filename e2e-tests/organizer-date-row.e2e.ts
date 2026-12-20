import { expect, test } from './fixtures';
import { EditPage, OpponentPage, ScrapePage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport } from './viewports';

const CONFIRM_REASON = 'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.';
const CHECK_CHIP = /^(Team schedule|Venue occupancy)/;

test.describe('Organizer page: Proposed Date row', () => {
  test('Hide takes a date out of voting and marks it hidden; Show brings it back', async ({page}) => {
    const {editPage} = await EditPage.createSession(page, ['2026-10-10T18:00', '2026-10-17T18:00']);
    const row = editPage.proposedDateRows.nth(0);

    await expect(row.getByText('Hidden', {exact: true}))
      .toHaveCount(0);
    await editPage.hideButton(0)
      .click();
    await expect(editPage.clipboardStatus)
      .toHaveText('Date hidden');
    await expect(row.getByText('Hidden', {exact: true}))
      .toBeVisible();
    await expect(editPage.showButton(0))
      .toBeFocused();
    // The other date is untouched.
    await expect(editPage.hideButton(1))
      .toBeVisible();

    await editPage.showButton(0)
      .click();
    await expect(editPage.clipboardStatus)
      .toHaveText('Date shown');
    await expect(row.getByText('Hidden', {exact: true}))
      .toHaveCount(0);
    await expect(editPage.hideButton(0))
      .toBeFocused();

    await expect(page)
      .toBeAccessible();
  });

  test('Delete asks first and says what is lost', async ({page}) => {
    const {editPage} = await EditPage.createSession(page, ['2026-10-10T18:00', '2026-10-17T18:00']);

    await expect(editPage.deleteButton(0))
      .toHaveText('Delete');
    await editPage.deleteButton(0)
      .click();
    await expect(editPage.deleteDialog(0))
      .toBeVisible();
    await expect(editPage.deleteDialog(0))
      .toContainText('All votes on it will be removed.');
    await editPage.deleteCancelButton(0)
      .click();
    await expect(editPage.deleteDialog(0))
      .toBeHidden();
    await expect(editPage.proposedDateRows)
      .toHaveCount(2);

    await editPage.deleteProposedDate(0);
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);
    await expect(editPage.proposedDateRows.nth(0)
      .getByRole('heading', {level: 4}))
      .toHaveText('Sa, Oct 17, 2026, 6:00 PM');
  });

  test('Confirm works only on accepted dates; the reason is stated once and goes when every date qualifies', async ({page}) => {
    const {editPage, session} = await EditPage.createSession(page, ['2026-10-10T18:00', '2026-10-17T18:00']);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      await expect(editPage.proposedDateRows.nth(0))
        .toContainText('Opponent captain: accepted');
      await expect(editPage.proposedDateRows.nth(1))
        .toContainText('Opponent captain: not accepted yet');
      await expect(editPage.confirmButton(0))
        .toBeEnabled();
      await expect(editPage.confirmButton(1))
        .toBeDisabled();
      await expect(editPage.confirmButton(1))
        .toHaveAccessibleDescription(CONFIRM_REASON);
      await expect(page.getByText(CONFIRM_REASON, {exact: true}))
        .toHaveCount(1);

      // The reason sits above the list, not under a row.
      const reasonBox = await page.getByText(CONFIRM_REASON, {exact: true})
        .boundingBox();
      const firstRowBox = await editPage.proposedDateRows.nth(0)
        .boundingBox();
      expect(reasonBox?.y)
        .toBeLessThan(firstRowBox?.y ?? 0);

      // One filled Confirm per confirmable row; the disabled one is outlined.
      expect(await filledButtonNames(page))
        .toEqual(['Confirm date']);
    }

    await expect(page)
      .toBeAccessible();

    // Once the opponent accepts the second date too, the reason goes.
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(1);
    await editPage.goto(session.editUrl);
    await expect(editPage.confirmButton(1))
      .toBeEnabled();
    await expect(page.getByText(CONFIRM_REASON, {exact: true}))
      .toHaveCount(0);
    expect(await filledButtonNames(page))
      .toEqual(['Confirm date', 'Confirm date']);

    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toHaveText('Status: Confirmed');
  });

  test('chips only for exceptions: a Clash has one, a clear date and a venue below its limit have none', async ({page}) => {
    // 10.10.2026 is clear; 04.12.2026 clashes with Burgdorf vs Thun; 30.03.2027
    // at venue 3 overlaps another Ostermundigen home match, but a single date
    // has no Venue Occupancy Limit, so that is no exception.
    const {editPage} = await EditPage.createSession(page, ['2026-10-10T18:00', '2026-12-04T18:00']);
    await editPage.openAddDates();
    await editPage.proposedDateTimeInput.fill('03/30/2027 08:00 pm');
    await editPage.addDateVenueSelect.selectOption('3');
    await editPage.addProposedDateButton.click();
    await expect(editPage.proposedDateRows)
      .toHaveCount(3);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      const clear = editPage.proposedDateRows.nth(0);
      const clash = editPage.proposedDateRows.nth(1);
      const busy = editPage.proposedDateRows.nth(2);
      await expect(clear.getByText(CHECK_CHIP))
        .toHaveCount(0);
      await expect(clear.getByText('(1) Turnhalle orange'))
        .toBeVisible();
      await expect(clash.getByText(CHECK_CHIP))
        .toHaveText(['Team schedule clash (away): 7:30 PM vs Burgdorf']);
      await expect(busy.getByText(CHECK_CHIP))
        .toHaveCount(0);
    }

    await expect(page)
      .toBeAccessible();
  });

  test('a date whose venue could not be checked keeps its "not checked" chip', async ({page}) => {
    // A championship without a season ("Sommerliga") has no window to scrape
    // the home club's matches in, so Venue Occupancy is never checked.
    const scrapePage = new ScrapePage(page);
    await page.goto('/create/scrape/matches?championship=Sommerliga&group=219397&teamtable=1732193'
                    + '&teamName=Ostermundigen&groupName=O40%201.%20Liga&leagueName=Sommerliga');
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('14.01.2027')
        .click(),
    ]);
    const editPage = new EditPage(page);
    await editPage.addProposedDate('2026-10-10T18:00');
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);

    await expect(editPage.proposedDateRows.nth(0)
      .getByText(CHECK_CHIP))
      .toHaveText(['Venue occupancy: not checked']);
    await expect(page)
      .toBeAccessible();
  });
});
