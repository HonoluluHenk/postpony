import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import type { SessionFixture } from './test-session';

/** Two Proposed Dates, the first Accepted by the Opponent Captain so the Organizer may confirm it. */
async function sessionWithAcceptedDate(
  page: Page,
): Promise<{ session: SessionFixture; editPage: EditPage }> {
  const { session, editPage } = await EditPage.createSession(page, [
    '2027-01-23T18:00',
    '2027-01-30T18:00',
  ]);
  const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
  await opponentPage.toggleAccepted(0);
  await editPage.goto(session.editUrl);
  return { session, editPage };
}

/** The Organizer confirms the first (Accepted) date in tab A. */
async function confirmFirstDate(editPage: EditPage, confirmedStatus: string): Promise<void> {
  await editPage.confirmDate(0);
  await expect(editPage.status).toHaveText(confirmedStatus);
}

test.describe('Refused partial updates in a stale tab', () => {
  test('Organizer: Hide after a confirm in another tab shows the reopen hint', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    const stalePage = await new EditPage(staleTab).goto(session.editUrl);
    await expect(stalePage.status).toHaveText('Status: Voting');
    await confirmFirstDate(editPage, 'Status: Confirmed');

    await stalePage.hideButton(1).click();

    await expect(staleTab.getByRole('alert')).toHaveText(
      'Reopen the postponement to change proposed dates or players.',
    );
    await expect(stalePage.hideButton(1)).toBeVisible();
    // The alert does not take focus: the user stays where they clicked.
    await expect(stalePage.hideButton(1)).toBeFocused();
    await expect(stalePage.status).toHaveText('Status: Voting');
    await expect(staleTab).toBeAccessible();
  });

  test('Organizer: after a reopen in another tab, Hide succeeds and clears the alert', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    const stalePage = await new EditPage(staleTab).goto(session.editUrl);
    await confirmFirstDate(editPage, 'Status: Confirmed');
    await stalePage.hideButton(1).click();
    await expect(staleTab.getByRole('alert')).toHaveText(
      'Reopen the postponement to change proposed dates or players.',
    );

    await editPage.reopen();
    await expect(editPage.status).toHaveText('Status: Voting');
    await stalePage.hideButton(1).click();

    await expect(
      stalePage.proposedDateRows.nth(1).getByText('Hidden', { exact: true }),
    ).toBeVisible();
    await expect(stalePage.showButton(1)).toBeVisible();
    await expect(staleTab.getByRole('alert')).toHaveCount(0);
    await expect(staleTab).toBeAccessible();
  });

  test('Opponent Captain: Accepted after a confirm in another tab shows the lock', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    const stalePage = await new OpponentPage(staleTab).goto(session.opponentCaptainHref);
    await expect(stalePage.status).toHaveText('Status: Voting');
    await confirmFirstDate(editPage, 'Status: Confirmed');

    await stalePage.toggleAccepted(1);

    await expect(staleTab.getByRole('alert')).toHaveText(
      'The postponement is confirmed: you can no longer change proposed dates or players.',
    );
    await expect(stalePage.status).toHaveText('Status: Voting');
    await expect(staleTab).toBeAccessible();
    // The refused tick was not saved: the Organizer's reloaded page still shows the date not accepted.
    await page.reload();
    await editPage.openDisclosure(editPage.otherProposedDates);
    await expect(
      editPage.otherProposedDates.getByText('Opponent captain: not accepted', { exact: true }),
    ).toBeVisible();
  });

  test('Organizer: on a phone, the refusal is in view next to "Add player"', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    await staleTab.setViewportSize({ width: 390, height: 844 });
    const stalePage = await new EditPage(staleTab).goto(session.editUrl);
    await stalePage.addPlayer('Anna Meier');
    await expect(stalePage.playerItem('Anna Meier')).toBeVisible();
    await confirmFirstDate(editPage, 'Status: Confirmed');

    await stalePage.addPlayer('anna meier');

    const alert = staleTab.getByRole('alert');
    await expect(alert).toHaveText('Reopen the postponement to change proposed dates or players.');
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(stalePage.addPlayerButton()).toBeInViewport({ ratio: 1 });
    await expect(stalePage.addPlayerButton()).toBeFocused();
    await expect(staleTab).toBeAccessible();
  });

  test('Opponent Captain: on a phone, the refusal is in view next to "Add player"', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    await staleTab.setViewportSize({ width: 390, height: 844 });
    const stalePage = await new OpponentPage(staleTab).goto(session.opponentCaptainHref);
    await confirmFirstDate(editPage, 'Status: Confirmed');

    await stalePage.addPlayer('Luca Rossi');

    const alert = staleTab.getByRole('alert');
    await expect(alert).toHaveText(
      'The postponement is confirmed: you can no longer change proposed dates or players.',
    );
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(stalePage.addPlayerButton).toBeInViewport({ ratio: 1 });
    await expect(stalePage.addPlayerButton).toBeFocused();
    await expect(staleTab).toBeAccessible();
  });

  test('Organizer: the refusal is in the page language (German)', async ({ page, context }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const germanUrl = new URL(session.editUrl);
    germanUrl.searchParams.set('lang', 'de-CH');
    const staleTab = await context.newPage();
    const stalePage = await new EditPage(staleTab).goto(germanUrl.toString());
    await expect(stalePage.status).toHaveText('Status: Abstimmung');
    // ?lang= persists as a cookie for the whole context, so tab A's confirm answers in German too.
    await confirmFirstDate(editPage, 'Status: Bestätigt');

    await stalePage.hideButton(1).click();

    await expect(staleTab.getByRole('alert')).toHaveText(
      'Öffne die Verschiebung wieder, bevor du Termine oder Spieler änderst.',
    );
    await expect(staleTab).toBeAccessible();
  });
});

test.describe('Accepted partial updates in a stale tab', () => {
  test('Opponent Captain: a new sort order after a confirm in another tab brings the Confirmed page', async ({
    page,
    context,
  }) => {
    const { session, editPage } = await sessionWithAcceptedDate(page);
    const staleTab = await context.newPage();
    const stalePage = await new OpponentPage(staleTab).goto(session.opponentCaptainHref);
    const title = staleTab.getByRole('heading', { level: 1 });
    await expect(title).toHaveText('Thun');
    await confirmFirstDate(editPage, 'Status: Confirmed');

    await stalePage.sortBy('Availability');

    // The title moves from the page header into the page head, so there is still exactly one.
    await expect(title).toHaveText('Sa January 23 6:00 PM 2027');
    await expect(stalePage.status).toHaveText('Status: Confirmed');
    await expect(stalePage.workflowInstructions).toContainText(
      'The organizer has confirmed a date. Voting and the roster are closed.',
    );
  });
});
