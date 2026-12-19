import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport } from './viewports';

test.describe('Organizer workflow guidance', () => {
  test('keeps Proposed Dates and bookmark controls visible on mobile while retaining workflow guidance', async ({page}) => {
    await setViewport(page, 'phone');

    const dates: [string, ...string[]] = ['2027-02-01T20:00', ...Array.from({length: 19}, (_, index) =>
      `2027-02-${String(index + 2).padStart(2, '0')}T20:00`)];
    const {session, editPage} = await EditPage.createSession(page, dates);

    await expect(page.getByRole('heading', {name: 'Proposed dates', exact: true, level: 2}))
      .toBeInViewport({ratio: 1});
    await expect(editPage.heading)
      .toHaveCount(1);
    const weekHeadings = editPage.proposedDateList.getByRole('heading', {level: 3});
    const dateHeadings = editPage.proposedDateList.getByRole('heading', {level: 4});
    await expect(weekHeadings.first())
      .toHaveAccessibleName(/Week 5.*Feb 1.*Feb 7/);
    await expect(dateHeadings)
      .toHaveCount(20);
    await expect(dateHeadings.first())
      .toHaveAccessibleName('Mo, Feb 1, 2027, 8:00 PM');

    const firstDate = editPage.proposedDateRows.first();
    await expect(firstDate.getByRole('checkbox'))
      .toHaveAccessibleName('Allow voting · Mo, Feb 1, 2027, 8:00 PM');
    await expect(firstDate.getByRole('button', {name: 'Delete · Mo, Feb 1, 2027, 8:00 PM'}))
      .toHaveAccessibleName('Delete · Mo, Feb 1, 2027, 8:00 PM');
    await expect(firstDate.getByRole('button', {name: 'Confirm date · Mo, Feb 1, 2027, 8:00 PM'}))
      .toHaveAccessibleName('Confirm date · Mo, Feb 1, 2027, 8:00 PM');

    // Twenty dates in one column never scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);

    await expect(editPage.bookmarkReminder)
      .toBeVisible();

    await expect(editPage.bookmarkCopyButton)
      .toBeVisible();
    await editPage.bookmarkCopyButton.click();
    await expect(editPage.clipboardStatus)
      .toHaveText('Copied to clipboard');

    const workflowInstructions = editPage.workflowInstructions;
    const workflowSummary = workflowInstructions.getByText('How it works', {exact: true});
    await expect(workflowSummary)
      .toBeVisible();
    await expect(workflowInstructions.getByRole('listitem'))
      .toHaveCount(0);

    await workflowSummary.focus();
    await page.keyboard.press('Enter');
    await expect(workflowInstructions.getByRole('listitem'))
      .toHaveCount(5);
    await expect(workflowInstructions.getByText(/Propose dates:/))
      .toBeVisible();
    await expect(page)
      .toBeAccessible();

    const germanUrl = new URL(session.editUrl);
    germanUrl.searchParams.set('lang', 'de-CH');
    await editPage.goto(germanUrl.toString());
    await expect(editPage.proposedDateList.getByRole('heading', {level: 4}).first())
      .toHaveAccessibleName(/Mo, 01\.02\.2027, 20:00/);
    await expect(page)
      .toBeAccessible();
  });
});
