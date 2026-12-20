import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import { setViewport } from './viewports';

async function top(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('expected a visible element');
  }
  return box.y;
}

test.describe('Voting: sharing row and "Add dates"', () => {
  test('a phone with twenty dates reaches the sharing links and the add forms above the list', async ({
    page,
  }) => {
    // Twenty dates through the single-date form need more than the default budget.
    test.slow();
    await setViewport(page, 'phone');
    // Twenty days inside the 14.01.2027 match's Planning Window (last day 11.02.2027).
    const dates: [string, ...string[]] = [
      '2027-01-21T20:00',
      ...Array.from(
        { length: 19 },
        (_, index) => new Date(Date.UTC(2027, 0, 22 + index)).toISOString().slice(0, 10) + 'T20:00',
      ),
    ];
    const { session, editPage } = await EditPage.createSession(page, dates);
    await editPage.goto(session.editUrl);

    await expect(editPage.proposedDateRows).toHaveCount(20);
    await expect(page.getByRole('button', { name: 'Organizer actions' })).toHaveCount(0);

    // Sharing row: my team's join link and the opponent captain link, each with its own copy button.
    const ownLink = page.getByRole('link', {
      name: 'My team invitation link (Ostermundigen)',
      exact: true,
    });
    const captainLink = page.getByRole('link', {
      name: 'Opponent captain link (Thun)',
      exact: true,
    });
    await expect(ownLink).toHaveAttribute('href', session.homeHref);
    await expect(captainLink).toHaveAttribute('href', session.opponentCaptainHref);
    await expect(
      page.getByRole('button', {
        name: 'Copy to clipboard · My team invitation link (Ostermundigen)',
      }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Copy to clipboard · Opponent captain link (Thun)' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /^Opponent team invitation link/ })).toHaveCount(0);
    await expect(page.getByText('invitation link to join')).toHaveCount(0);

    // Heading, "Add dates", list actions and sort all come before the first date.
    const heading = page.getByRole('heading', { name: 'Proposed dates', exact: true, level: 2 });
    const firstRow = editPage.proposedDateRows.first();
    const firstRowTop = await top(firstRow);
    for (const above of [
      captainLink,
      heading,
      editPage.addDatesButton,
      editPage.exportCalendarLink,
      page.getByRole('button', { name: 'Refresh schedule check' }),
      editPage.sortControl,
    ]) {
      expect(await top(above)).toBeLessThan(firstRowTop);
    }
    await expect(editPage.proposedDateTimeInput).toBeHidden();
    await expect(editPage.generateForm).toBeHidden();

    // Keyboard only: Enter opens the forms and lands in the first field.
    await expect(editPage.addDatesButton).toHaveAttribute('aria-expanded', 'false');
    await editPage.addDatesButton.focus();
    await page.keyboard.press('Enter');
    await expect(editPage.addDatesButton).toHaveAttribute('aria-expanded', 'true');
    await expect(editPage.fromDateInput).toBeFocused();
    await expect(
      page.getByRole('heading', { name: 'Generate proposed dates', exact: true, level: 3 }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Add one date', exact: true, level: 3 }),
    ).toBeVisible();
    expect(await top(editPage.addProposedDateButton)).toBeLessThan(await top(firstRow));
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await expect(page).toBeAccessible();

    // Enter on the button again closes them.
    await editPage.addDatesButton.focus();
    await page.keyboard.press('Enter');
    await expect(editPage.generateForm).toBeHidden();
    await expect(editPage.addDatesButton).toBeFocused();

    // After an unrelated HTMX update the control is still there and still works.
    await editPage.toggleVotable(0);
    await expect(editPage.clipboardStatus).toHaveText('Date hidden');
    await editPage.addDatesButton.click();
    await expect(editPage.fromDateInput).toBeFocused();

    // Adding a date keeps the forms open: the result shows next to what was filled in.
    await editPage.addProposedDate('2027-02-10T20:00');
    await expect(editPage.proposedDateRows).toHaveCount(21);
    await expect(
      page.getByRole('paragraph').filter({ hasText: 'Proposed date added' }),
    ).toBeVisible();
    await expect(editPage.addProposedDateButton).toBeVisible();
    await expect(editPage.addProposedDateButton).toBeFocused();
  });

  test('a failed Generate keeps the forms open, the error at the field and focus on Generate', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-02-01T20:00']);
    await editPage.goto();

    await editPage.openAddDates();
    await editPage.generateProposedDates([{ weekday: 1, time: 'nonsense' }]);

    await expect(page.getByText('Enter a valid time')).toBeVisible();
    await expect(editPage.addDatesButton).toHaveAttribute('aria-expanded', 'true');
    // Focus stays on the submit the user pressed, not on <body>.
    await expect(editPage.generateSubmitButton).toBeFocused();
  });

  test('German names the control "Termine hinzufügen"', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-02-01T20:00']);
    const germanUrl = new URL(session.editUrl);
    germanUrl.searchParams.set('lang', 'de-CH');
    await editPage.goto(germanUrl.toString());

    await page.getByRole('button', { name: 'Termine hinzufügen', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Mehrere Termine vorschlagen', exact: true, level: 3 }),
    ).toBeVisible();
  });

  test('a confirmed postponement offers no "Add dates"', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-02-01T20:00']);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);

    await editPage.confirmDate(0);

    await expect(editPage.status).toHaveText('Status: Confirmed');
    await expect(editPage.addDatesButton).toHaveCount(0);
    await expect(editPage.proposedDateTimeInput).toHaveCount(0);
  });
});
