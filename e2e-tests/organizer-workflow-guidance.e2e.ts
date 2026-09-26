import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport } from './viewports';

test.describe('Organizer workflow guidance', () => {
  test('keeps Proposed Dates and bookmark controls visible on mobile while retaining workflow guidance', async ({page}) => {
    await setViewport(page, 'phone');

    const dates = Array.from({length: 20}, (_, index) =>
      `2027-02-${String(index + 1).padStart(2, '0')}T20:00`);
    const {editPage} = await EditPage.createSession(page, dates);

    await expect(page.getByRole('heading', {name: 'Proposed Dates', exact: true, level: 2}))
      .toBeInViewport({ratio: 1});
    await expect(editPage.bookmarkToast)
      .toBeVisible();

    const copyButton = editPage.bookmarkToast.getByRole('button', {name: 'Copy the page address'});
    await expect(copyButton)
      .toBeVisible();
    await copyButton.click();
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
  });
});
