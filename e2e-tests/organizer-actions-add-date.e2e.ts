import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport } from './viewports';

test.describe('Organizer actions', () => {
  test('organizer can reach Add Proposed Date from keyboard-operable actions on a long phone edit page', async ({page}) => {
    await setViewport(page, 'phone');

    const dates = Array.from({length: 20}, (_, index) =>
      `2027-02-${String(index + 1).padStart(2, '0')}T20:00`);
    const {session, editPage} = await EditPage.createSession(page, dates);

    await expect(editPage.status)
      .toContainText('Voting');
    await expect(editPage.proposedDateRows)
      .toHaveCount(20);

    const actionsButton = page.getByRole('button', {name: 'Organizer actions', exact: true});
    const datesHeading = page.getByRole('heading', {name: 'Proposed Dates', exact: true, level: 2});
    await expect(actionsButton)
      .toBeVisible();
    await expect(datesHeading)
      .toBeVisible();
    const actionsPrecedeDates = await actionsButton.evaluate((button) => {
      const section = document.getElementById('proposed-dates-management');
      return section !== null && Boolean(button.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(actionsPrecedeDates)
      .toBe(true);

    const dialog = page.getByRole('dialog', {name: 'Organizer actions'});
    const addDateLink = dialog.getByRole('link', {name: 'Add Proposed Date', exact: true});
    const cancelButton = dialog.getByRole('button', {name: 'Cancel', exact: true});

    await actionsButton.focus();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeVisible();
    await expect(addDateLink)
      .toBeFocused();
    await expect(page)
      .toBeAccessible();
    await expect(dialog.getByRole('link'))
      .toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(cancelButton)
      .toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeHidden();
    await expect(actionsButton)
      .toBeFocused();
    await expect(page)
      .toBeAccessible();

    await page.keyboard.press('Enter');
    await expect(addDateLink)
      .toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog)
      .toBeHidden();
    await expect(actionsButton)
      .toBeFocused();

    await page.keyboard.press('Enter');
    await expect(addDateLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeHidden();
    await expect(editPage.proposedDateTimeInput)
      .toBeFocused();

    await editPage.toggleVotable(0);
    await expect(editPage.votableCheckbox(0))
      .not
      .toBeChecked();
    await expect(actionsButton)
      .toBeVisible();
    await expect(editPage.proposedDateRows)
      .toHaveCount(20);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await expect(page)
      .toBeAccessible();

    const germanUrl = new URL(session.editUrl);
    germanUrl.searchParams.set('lang', 'de-CH');
    await editPage.goto(germanUrl.toString());
    const germanActionsButton = page.getByRole('button', {name: 'Aktionen für den Organisator', exact: true});
    await expect(germanActionsButton)
      .toBeVisible();
    await germanActionsButton.click();
    await expect(page.getByRole('dialog', {name: 'Aktionen für den Organisator'}).getByRole('link', {
      name: 'Termin vorschlagen',
      exact: true,
    }))
      .toBeVisible();

    const frenchUrl = new URL(session.editUrl);
    frenchUrl.searchParams.set('lang', 'fr-CH');
    await editPage.goto(frenchUrl.toString());
    await expect(page.getByRole('button', {name: 'Organizer actions', exact: true}))
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
  });
});
