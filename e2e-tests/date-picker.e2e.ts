import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport, viewports } from './viewports';

test.describe('Proposed date picker', () => {
  test('opens via the explicit button and writes locale-format tokens', async ({ page }) => {
    await EditPage.createSession(page);

    const editPage = new EditPage(page);
    const input = editPage.proposedDateTimeInput;
    await expect(input).toHaveAttribute('type', 'text');

    // Focusing the text field must not open the picker on its own.
    await input.focus();
    await expect(page.locator('.air-datepicker.-active-')).not.toBeVisible();

    // The explicit calendar button opens it.
    await editPage.pickerButton.click();
    const picker = page.locator('.air-datepicker.-active-');
    await expect(picker).toBeVisible();

    // The picker only offers quarter-hour slots: the minute slider steps by 15
    // while the hour slider keeps its 1-hour steps.
    await expect(picker.locator('input[name="minutes"]')).toHaveAttribute('step', '15');
    await expect(picker.locator('input[name="hours"]')).toHaveAttribute('step', '1');

    await expect(page).toBeAccessible();

    // The fixture match has no time yet, so the input starts empty and the
    // picker opens on the current month, moved into the Planning Window. Click
    // its first pickable day: exclude -other-month- (adjacent-month filler) and
    // -disabled- (outside the Planning Window) cells.
    await picker.locator('[data-iso-date]:not(.-other-month-):not(.-disabled-)').first().click();

    // The picker writes the locale's token format (en-US default in e2e).
    await expect(input).toHaveValue(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2} (am|pm)$/);
  });

  test('stays live after an HTMX error re-render of the section', async ({ page }) => {
    await EditPage.createSession(page);

    const editPage = new EditPage(page);

    // An invalid datetime submission swaps the section back with a re-initted
    // picker; the fresh calendar button must still open it.
    await editPage.proposedDateTimeInput.fill('not-a-date');
    await editPage.addProposedDateButton.click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Enter the date and time as MM/DD/YYYY hh:mm am' }),
    ).toBeVisible();

    await editPage.pickerButton.click();
    await expect(page.locator('.air-datepicker.-active-')).toBeVisible();
  });

  test('From and To pickers open via their buttons and write locale tokens', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page);

    // Each of the generator's From/To fields gets its own explicit calendar
    // button with a distinct accessible name.
    const pickers: {
      button: Locator;
      input: Locator;
    }[] = [
      { button: editPage.fromDatePickerButton, input: editPage.fromDateInput },
      { button: editPage.toDatePickerButton, input: editPage.toDateInput },
    ];
    for (const { button, input } of pickers) {
      // Focusing the text field must not open the picker on its own.
      await input.focus();
      await expect(page.locator('.air-datepicker.-active-')).not.toBeVisible();

      // The explicit calendar button opens the date-only picker.
      await button.click();
      const picker = page.locator('.air-datepicker.-active-');
      await expect(picker).toBeVisible();

      // Date-only pickers have no time sliders.
      await expect(picker.locator('input[name="hours"]')).toHaveCount(0);
      await expect(picker.locator('input[name="minutes"]')).toHaveCount(0);

      // An open From/To picker passes the accessibility check.
      await expect(page).toBeAccessible();

      // Click the first enabled in-month day. In this fixture that is From's
      // prefilled day (the Planning Window's first day): confirming the
      // selected day must keep the field filled, not toggle it off.
      await picker.locator('[data-iso-date]:not(.-other-month-):not(.-disabled-)').first().click();

      // The picker writes the locale's date-only token format (en-US MM/dd/yyyy).
      await expect(input).toHaveValue(/^\d{2}\/\d{2}\/\d{4}$/);

      // The choice is made: the picker closes by itself.
      await expect(picker).not.toBeVisible();
      await expect(button).toBeFocused();
    }
  });

  test('closes on Escape, on a press outside and when another picker opens', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page);
    await setViewport(page, 'phoneSmall');
    const pickers = page.locator('.air-datepicker');
    const fromButton = editPage.fromDatePickerButton;
    const timeButton = editPage.generateTimePickerButton(0);

    for (const button of [fromButton, timeButton]) {
      await button.click();
      await expect(pickers).toHaveCount(1);
      const scrollY = await page.evaluate(() => window.scrollY);

      await page.keyboard.press('Escape');
      await expect(pickers).toHaveCount(0);
      await expect(button).toBeFocused();
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    }

    // The month arrow is drawn anew by the press on it: that press is still inside.
    await fromButton.click();
    const month = pickers.locator('.air-datepicker-nav--title');
    const firstMonth = await month.innerText();
    await pickers.locator('[data-action="next"]').click();
    await expect(month).not.toHaveText(firstMonth);
    await expect(pickers).toHaveCount(1);
    await fromButton.click();
    await expect(pickers).toHaveCount(0);

    // Opened by keyboard, so no press outside closes the first one.
    await fromButton.press('Enter');
    await expect(pickers).toHaveCount(1);
    await timeButton.press('Enter');
    await expect(pickers.locator('input[name="hours"]')).toHaveCount(1);
    await expect(pickers).toHaveCount(1);

    await editPage.generateTimeInput(4).click();
    await expect(pickers).toHaveCount(0);
    await expect(editPage.generateTimeInput(4)).toBeFocused();
  });
});

test.describe('Proposed date picker on touch devices', () => {
  test.use({ viewport: viewports.phone, isMobile: true, hasTouch: true });

  test('also uses the text input with a button-opened picker', async ({ page }) => {
    await EditPage.createSession(page);

    const editPage = new EditPage(page);
    const input = editPage.proposedDateTimeInput;
    await expect(input).toHaveAttribute('type', 'text');

    await editPage.pickerButton.click();
    await expect(page.locator('.air-datepicker.-active-')).toBeVisible();
  });
});
