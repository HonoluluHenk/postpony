import { boxOf } from './box-of';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport } from './viewports';

const CONFIRM_REASON =
  'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.';
const CHECK_CHIP = /^(\d+ clash|No other matches|Schedule not checked|Venue limit|Venue occupancy)/;

test.describe('Organizer page: Proposed Date row', () => {
  test('Hide takes a date out of voting and marks it hidden; Show brings it back', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);
    const row = editPage.proposedDateRows.nth(0);

    await expect(row.getByText('Hidden', { exact: true })).toHaveCount(0);
    await editPage.hideButton(0).click();
    await expect(editPage.clipboardStatus).toHaveText('Date hidden');
    await expect(row.getByText('Hidden', { exact: true })).toBeVisible();
    await expect(editPage.showButton(0)).toBeFocused();
    // The other date is untouched.
    await expect(editPage.hideButton(1)).toBeVisible();

    await editPage.showButton(0).click();
    await expect(editPage.clipboardStatus).toHaveText('Date shown');
    await expect(row.getByText('Hidden', { exact: true })).toHaveCount(0);
    await expect(editPage.hideButton(0)).toBeFocused();
  });

  test('hiding the only date tells the Organizer in the Status to show one', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const step = page.getByRole('listitem').filter({ hasText: 'Show a date.' });

    await editPage.hideButton(0).click();
    await expect(editPage.clipboardStatus).toHaveText('Date hidden');
    await page.getByRole('button', { name: 'Status: Voting' }).click();
    await expect(step).toBeVisible();

    await editPage.showButton(0).click();
    await expect(editPage.clipboardStatus).toHaveText('Date shown');
    await page.getByRole('button', { name: 'Status: Voting' }).click();
    await expect(page.getByText("Send both links under 'Sharing links'.")).toBeVisible();
    await expect(step).toHaveCount(0);
  });

  test('Delete asks first and says what is lost', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);

    await expect(editPage.deleteButton(0)).toHaveText('Delete');
    await editPage.deleteButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeVisible();
    await expect(editPage.deleteDialog(0)).toContainText('All votes on it will be removed.');
    await editPage.deleteCancelButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeHidden();
    await expect(editPage.proposedDateRows).toHaveCount(2);

    await editPage.deleteProposedDate(0);
    await expect(editPage.proposedDateRows).toHaveCount(1);
    await expect(editPage.proposedDateRows.nth(0).getByRole('heading', { level: 4 })).toHaveText(
      'Sa, Jan 30, 2027, 6:00 PM',
    );
  });

  test('Confirm works only on accepted dates; the reason is stated once and goes when every date qualifies', async ({
    page,
  }) => {
    const { editPage, session } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      await expect(editPage.proposedDateRows.nth(0)).toContainText('Opponent captain: accepted');
      await expect(editPage.proposedDateRows.nth(1)).toContainText(
        'Opponent captain: not accepted yet',
      );
      await expect(editPage.confirmButton(0)).toBeEnabled();
      await expect(editPage.confirmButton(1)).toBeDisabled();
      await expect(editPage.confirmButton(1)).toHaveAccessibleDescription(CONFIRM_REASON);
      await expect(page.getByText(CONFIRM_REASON, { exact: true })).toHaveCount(1);

      // The reason sits above the list, not under a row.
      const reasonBox = await boxOf(page.getByText(CONFIRM_REASON, { exact: true }));
      const firstRowBox = await boxOf(editPage.proposedDateRows.nth(0));
      expect(reasonBox.y).toBeLessThan(firstRowBox.y);

      // One filled Confirm per confirmable row; the disabled one is outlined.
      expect(await filledButtonNames(page)).toEqual(['Confirm date']);
    }

    await expect(page).toBeAccessible();

    // Once the opponent accepts the second date too, the reason goes.
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(1);
    await editPage.goto(session.editUrl);
    await expect(editPage.confirmButton(1)).toBeEnabled();
    await expect(page.getByText(CONFIRM_REASON, { exact: true })).toHaveCount(0);
    expect(await filledButtonNames(page)).toEqual(['Confirm date', 'Confirm date']);

    await editPage.confirmDate(0);
    await expect(editPage.status).toHaveText('Status: Confirmed');
  });

  test('a clear date shows the all-clear chip; a Clash shows its chip instead', async ({
    page,
  }) => {
    // 23.01.2027 is clear; 30.01.2027 clashes with Thun vs Bern. A venue
    // below its limit has no chip: that needs the 30.03.2027 club
    // meeting, outside this match's Planning Window (clash-checks.e2e.ts).
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T12:00',
    ]);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();

      const clear = editPage.proposedDateRows.nth(0);
      const clash = editPage.proposedDateRows.nth(1);
      await expect(clear.getByRole('button', { name: CHECK_CHIP })).toHaveText([
        /^No other matches · /,
      ]);
      await expect(clear.getByText('(1) Turnhalle orange')).toBeVisible();
      await expect(clash.getByRole('button', { name: CHECK_CHIP })).toHaveText([/^1 clash · /]);
    }

    await expect(page).toBeAccessible();
  });

  test('a date whose venue cannot be checked says "not checked"', async ({ page }) => {
    const editPage = await EditPage.createSessionWithUncheckedVenue(page, '2027-01-23T18:00');

    const row = editPage.proposedDateRows.nth(0);
    // Plain text, not a chip: no check can deliver this championship's Venue Occupancy.
    await expect(row.getByText('Venue occupancy not checked', { exact: true })).toBeVisible();
    await expect(row.getByRole('button', { name: CHECK_CHIP })).toHaveText([
      /^No other matches · /,
    ]);
    await expect(page).toBeAccessible();
  });
});
