import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage } from './pages';
import type { VoteType } from './pages/JoinPage';
import { filledButtonNames } from './semantic-asserts';
import type { SessionFixture } from './test-session';
import { setToday } from './test-clock';
import { setViewport } from './viewports';

function fontSize(heading: Locator): Promise<string> {
  return heading.evaluate((el) => getComputedStyle(el).fontSize);
}

/** The Opponent Captain accepts the first date, the Organizer confirms it; ends on the Confirmed Opponent page. */
async function confirmFirstDate(
  page: Page,
  session: SessionFixture,
  editPage: EditPage,
): Promise<OpponentPage> {
  const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
  await opponentPage.toggleAccepted(0);
  await editPage.goto(session.editUrl);
  await editPage.confirmDate(0);
  await expect(editPage.status).toHaveText('Status: Confirmed');
  return opponentPage.goto(session.opponentCaptainHref);
}

test.describe('Opponent Captain', () => {
  test('manages the own roster, votable and accepted flags within the scoped view', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

    // The headline names the opponent side (Thun), never the organizer side.
    await expect(opponentPage.heading).toContainText('Thun');
    await expect(opponentPage.heading).not.toContainText('Ostermundigen');

    // Roster: add a player to the opponent team, then remove them.
    await opponentPage.addPlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice')).toBeVisible();

    await opponentPage.removePlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice')).toHaveCount(0);

    // Only the opponent team's tally is shown.
    await expect(opponentPage.teamTally(0)).toContainText('Votes team Thun:');

    // Turn the opponent team's Votable off, then back on.
    await opponentPage.toggleOpponentVotable(0);
    await expect(opponentPage.opponentVotableCheckbox(0)).not.toBeChecked();
    await opponentPage.toggleOpponentVotable(0);
    await expect(opponentPage.opponentVotableCheckbox(0)).toBeChecked();

    // Mark a date accepted, then un-mark it.
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.acceptedCheckbox(0)).toBeChecked();
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.acceptedCheckbox(0)).not.toBeChecked();

    // No organizer affordances: propose, votable toggle, or confirm.
    await expect(page.getByRole('button', { name: 'Add proposed date' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Confirm date' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^(Hide|Show) · / })).toHaveCount(0);

    await expect(page).toBeAccessible();
  });

  test('lists an added player in alphabetical position, also after a reload', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.addPlayer('Abel');
    await expect(opponentPage.playerItem('Abel')).toBeVisible();

    await opponentPage.addPlayer('Aaron');

    // Added last, listed first; the scraped players follow.
    await expect(opponentPage.playerItems.nth(0)).toContainText('Aaron');
    await expect(opponentPage.playerItems.nth(1)).toContainText('Abel');
    await page.reload();
    await expect(opponentPage.playerItems.nth(0)).toContainText('Aaron');
    await expect(opponentPage.playerItems.nth(1)).toContainText('Abel');
  });

  test('refuses a name already on the team at the field, and focus stays on "Add player"', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.addPlayer('Luca Rossi');
    await expect(opponentPage.playerItem('Luca Rossi')).toBeVisible();
    const rosterSize = await opponentPage.playerItems.count();

    await opponentPage.addPlayer('LUCA ROSSI');

    await expect(page.getByRole('alert')).toHaveText('Player name is already on this team');
    await expect(opponentPage.playerNameInput).toHaveValue('LUCA ROSSI');
    await expect(opponentPage.playerNameInput).toHaveAttribute('aria-invalid', 'true');
    await expect(opponentPage.playerNameInput).toHaveAccessibleDescription(
      'Player name is already on this team',
    );
    await expect(opponentPage.addPlayerButton).toBeFocused();
    await expect(opponentPage.playerItems).toHaveCount(rosterSize);
    await expect(page).toBeAccessible();
  });

  // User decision (ticket 30): the confirmed head names the team's votes, so the roster section goes; its link stays.
  test("drops the roster and keeps the team's invite link once the postponement is confirmed", async ({
    page,
  }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.addPlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice')).toBeVisible();

    await confirmFirstDate(page, session, editPage);

    await expect(page.getByRole('heading', { name: 'Your team roster' })).toHaveCount(0);
    await expect(opponentPage.roster).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Remove Opponent Alice' })).toHaveCount(0);
    await expect(opponentPage.playerNameInput).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add player' })).toHaveCount(0);
    // The player is named in the head, with the vote on the confirmed date.
    await expect(opponentPage.teamVote('Thun', 'Opponent Alice')).toHaveText(
      'Opponent Alice No vote (not joined)',
    );
    // The team's link moved under "Sharing links", its copy button named after it. The href is what the
    // captain hands on: the join page of the own team with its Player Password.
    await expect(page.getByRole('heading', { level: 2, name: 'Sharing links' })).toBeVisible();
    await expect(opponentPage.teamInviteLink).toHaveAttribute(
      'href',
      new RegExp(`/join/${session.id}/away\\?token=${session.awayToken}$`),
    );
    await expect(
      page.getByRole('button', { name: 'Copy to clipboard · My team invitation link (Thun)' }),
    ).toBeVisible();
    await expect(page).toBeAccessible();
  });

  test('shows the workflow instructions and remembers their collapsed state across reloads', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

    // The instructions render open with the four opponent-captain steps.
    const instructions = opponentPage.workflowInstructions;
    await expect(instructions).toHaveAttribute('open', '');
    await expect(instructions.locator('summary')).toHaveText('How it works');
    await expect(instructions.locator('li')).toHaveCount(4);
    // Step 1 says the roster is optional: players add themselves via the invitation link.
    await expect(instructions.getByRole('listitem').first()).toHaveText(
      "Check your roster (optional): add or remove players in 'Your team roster'. Anyone missing can add themselves via the invitation link.",
    );
    // The availability-sort explanation rides along in the block.
    await expect(instructions).toContainText('Tip: sorting by availability');
    // A page section, not a card (cards only around repeated items); same for the status.
    const statusChip = page.getByRole('button', { name: 'Status: Voting', exact: true });
    for (const block of [instructions, statusChip.locator('..')]) {
      await expect(block).toHaveCSS('border-top-width', '0px');
      await expect(block).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    // One left edge: the unboxed status chip starts where main does.
    const chipBox = await statusChip.boundingBox();
    const mainBox = await page.getByRole('main').boundingBox();
    expect(chipBox?.x).toBeCloseTo(mainBox?.x ?? Number.NaN, 0);

    // Collapse; the closed state survives a reload.
    await instructions.locator('summary').click();
    await expect(instructions).not.toHaveAttribute('open');
    await page.reload();
    await expect(opponentPage.workflowInstructions).not.toHaveAttribute('open');
  });

  // User decision: once the Organizer confirms, the Opponent Captain's toggles go and "How it works" closes on its note.
  test('locks the toggles and closes "How it works" once a date is confirmed', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status).toHaveText('Status: Confirmed');

    await opponentPage.goto(session.opponentCaptainHref);

    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(opponentPage.workflowInstructions).not.toHaveAttribute('open');
    await expect(opponentPage.workflowInstructions).toContainText(
      'The organizer has confirmed a date. Voting and the roster are closed.',
    );
  });

  // User decision (ticket 19): in Confirmed the page leads with the result, like the Organizer page.
  test('leads with the confirmed date as the page heading once confirmed', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    // While voting the heading is the own team's name.
    await expect(page.getByRole('heading', { level: 1, name: 'Thun', exact: true })).toBeVisible();
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status).toHaveText('Status: Confirmed');

    await opponentPage.goto(session.opponentCaptainHref);

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sa January 23 6:00 PM 2027', exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Ostermundigen vs Thun', { exact: true })).toBeVisible();
  });

  // User decisions (tickets 27 and 30): the Confirmed Opponent page follows the Organizer page's Confirmed view.
  test('shows the confirmed result as the Organizer page does', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);
    // One player the captain added (never joined), one who joined and voted on the date to be confirmed.
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.addPlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice')).toBeVisible();
    const joinPage = await new JoinPage(page).goto(session.awayHref);
    await joinPage.join('Bob');
    await joinPage.castVote(0, 'Yes');

    await confirmFirstDate(page, session, editPage);
    await editPage.goto(session.editUrl);
    const organizerH1 = await fontSize(page.getByRole('heading', { level: 1 }));
    const organizerH2 = await fontSize(
      page.getByRole('heading', { level: 2, name: 'Other proposed dates' }),
    );
    await opponentPage.goto(session.opponentCaptainHref);

    // The date h1 leads with the Organizer page's weight: same h1 and section heading sizes.
    const otherDates = page.getByRole('heading', { level: 2, name: 'Other proposed dates' });
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sa January 23 6:00 PM 2027' }),
    ).toHaveCSS('font-size', organizerH1);
    await expect(otherDates).toHaveCSS('font-size', organizerH2);
    await expect(page.getByRole('heading', { level: 2, name: 'Sharing links' })).toHaveCSS(
      'font-size',
      organizerH2,
    );
    // The head: where the match is played and each player's vote on the confirmed date, without opening anything.
    await expect(
      page.getByText(
        'Turnhalle orange, UG, Schule Dennigkofen, Dennigkofenweg 169, 3072 Ostermundigen',
        { exact: true },
      ),
    ).toBeVisible();
    // The scraped roster is listed too; these two are the ones this test set up.
    await expect(opponentPage.teamVote('Thun', 'Opponent Alice')).toBeVisible();
    await expect(opponentPage.teamVote('Thun', 'Opponent Alice')).toHaveText(
      'Opponent Alice No vote (not joined)',
    );
    await expect(opponentPage.teamVote('Thun', 'Bob')).toBeVisible();
    await expect(opponentPage.teamVote('Thun', 'Bob')).toHaveText('Bob Yes');
    // The status sits in the head's meta line, once; the status card is gone.
    await expect(page.getByText(/^Originally Th January 14 /)).toBeVisible();
    await expect(opponentPage.status).toHaveText('Status: Confirmed');
    // The confirmed date left the list; the other one is history behind a closed disclosure.
    await expect(
      page.getByRole('heading', { level: 2, name: 'Proposed dates', exact: true }),
    ).toHaveCount(0);
    await expect(page.getByText('January 30', { exact: true })).toBeHidden();
    await otherDates.click();
    await expect(page.getByText('January 30', { exact: true })).toBeVisible();
    await expect(page.getByText('January 23', { exact: true })).toHaveCount(0);
    // The history rows keep their text tally.
    await expect(page.getByText('Votes team Thun: 0 (0/0/0)', { exact: true })).toBeVisible();
    // Nothing left to change: no schedule re-check, no sort.
    await expect(opponentPage.refreshButton).toHaveCount(0);
    await expect(opponentPage.sortControl).toHaveCount(0);
    await expect(page).toBeAccessible();

    // Phones keep the year, as on the Organizer page.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(opponentPage.dateRows.first().getByText('2027', { exact: true })).toBeVisible();
    await expect(page).toBeAccessible();
  });

  // User decision (ticket 30): the result's one action is putting it in the calendar.
  test('offers the calendar export of the confirmed date as the only filled button', async ({
    page,
  }) => {
    const { session, editPage } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);
    // While voting nothing is exported here.
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await expect(opponentPage.exportCalendarLink).toHaveCount(0);

    await confirmFirstDate(page, session, editPage);

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await expect(opponentPage.exportCalendarLink).toBeVisible();
      expect(await filledButtonNames(page)).toEqual([
        expect.stringContaining('Export as calendar (.ics)'),
      ]);
    }
    // A real download, not a swapped page. What the file holds: `opponent/ical-get.spec.ts`.
    const downloadPromise = page.waitForEvent('download');
    await opponentPage.exportCalendarLink.click();
    expect((await downloadPromise).suggestedFilename()).toMatch(/\.ics$/);
    await expect(page).toBeAccessible();
  });

  test('refuses the calendar export without the captain password and before a date is confirmed', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const exportUrl = session.opponentCaptainHref.replace('?', '/calendar.ics?');

    const noPassword = await page.request.get(`/opponent/${session.id}/calendar.ics`);
    expect(noPassword.status()).toBe(403);
    const wrongPassword = await page.request.get(
      `/opponent/${session.id}/calendar.ics?opponentCaptainPassword=WRONG`,
    );
    expect(wrongPassword.status()).toBe(403);
    // Still voting: the page links no export, and the route has nothing to give.
    const response = await page.goto(exportUrl);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('alert')).toContainText(
      'The calendar export is available once a date is confirmed.',
    );
  });

  // User decision (ticket 30): the Opponent page takes the Organizer page's surface and section styles while voting too.
  for (const width of ['desktop', 'phone'] as const) {
    test(`uses the Organizer page's surface and section styles while voting at the ${width} width`, async ({
      page,
    }) => {
      const { session } = await EditPage.createSession(page, [
        '2027-01-23T18:00',
        '2027-01-30T18:00',
      ]);
      await setViewport(page, width);
      const organizerH2 = await fontSize(
        page.getByRole('heading', { level: 2, name: 'Sharing links' }),
      );
      const organizerDateFont = await page
        .getByText('January 23', { exact: true })
        .evaluate((el) => getComputedStyle(el).fontFamily);

      const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

      // The h1 (the team) clearly leads the section headings, which are the Organizer page's.
      const sections = [
        page.getByRole('heading', { level: 2, name: 'Your team roster' }),
        page.getByRole('heading', { level: 2, name: 'Proposed dates', exact: true }),
      ];
      const h1Size = Number.parseFloat(await fontSize(opponentPage.heading));
      for (const section of sections) {
        await expect(section).toHaveCSS('font-size', organizerH2);
        expect(h1Size).toBeGreaterThanOrEqual(Number.parseFloat(organizerH2) * 1.25);
      }
      // The Organizer page's condensed date numerals.
      expect(
        await page
          .getByText('January 23', { exact: true })
          .evaluate((el) => getComputedStyle(el).fontFamily),
      ).toBe(organizerDateFont);
      expect(organizerDateFont).toContain('Condensed');
      // Nothing scrolls sideways.
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);
      await expect(page).toBeAccessible();
    });
  }

  // Ticket 27: a tab opened while voting picks up the Confirmed head and note on its next swap.
  test('replaces the Voting steps in a stale tab once the Organizer confirms', async ({
    page,
    context,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-01-30T18:00',
    ]);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    const organizerTab = await context.newPage();
    const organizerPage = new EditPage(organizerTab);
    await organizerPage.goto(session.editUrl);
    await organizerPage.confirmDate(0);
    await expect(organizerPage.status).toHaveText('Status: Confirmed');
    await organizerTab.close();

    await opponentPage.sortBy('Availability');

    await expect(
      page.getByRole('heading', { level: 1, name: 'Sa January 23 6:00 PM 2027' }),
    ).toBeVisible();
    // The status moved into the head with it: one status on the page, not the stale card's "Voting".
    await expect(opponentPage.status).toHaveText('Status: Confirmed');
    await expect(opponentPage.workflowInstructions).toContainText(
      'The organizer has confirmed a date. Voting and the roster are closed.',
    );
    await expect(opponentPage.workflowInstructions.getByRole('listitem')).toHaveCount(0);
  });

  test('sorts the proposed dates by availability and keeps the sort across a mutation', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-21T20:00',
      '2027-01-28T20:00',
    ]);

    // Two opponent-side players vote so the default format (2–3 players) has
    // playable dates: the first two reach two available, the third none.
    const joinPage = new JoinPage(page);
    const voteAs = async (name: string, votes: VoteType[]): Promise<void> => {
      await page.evaluate((sid) => {
        localStorage.removeItem(`postpony-player-${sid}-away`);
      }, session.id);
      await joinPage.goto(session.awayHref);
      await joinPage.join(name);
      for (const [i, vote] of votes.entries()) {
        await joinPage.castVote(i, vote);
      }
    };
    await voteAs('Alice', ['Yes', 'Yes', 'No']);
    await voteAs('Bob', ['Yes', 'IfNecessary', 'No']);

    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

    // Default Date sort: one ISO-week group per date.
    await expect(opponentPage.sortRadio('Date')).toBeChecked();
    await expect(opponentPage.groupHeads).toHaveCount(3);

    // Availability sort: two available dates rank reduced strength, the
    // unplayable one follows; dates stay ascending within each band.
    await opponentPage.sortBy('Availability');
    await expect(opponentPage.sortRadio('Availability')).toBeChecked();
    await expect(page).toHaveURL(/sort=availability/);
    await expect(opponentPage.groupHeads).toHaveCount(2);
    await expect(opponentPage.groupHeads.nth(0)).toHaveAccessibleName('Reduced strength (2)');
    await expect(opponentPage.groupHeads.nth(1)).toHaveAccessibleName('Not playable (1)');

    // A mutation (accepted toggle) recovers the sort from the current URL.
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.sortRadio('Availability')).toBeChecked();
    await expect(page).toHaveURL(/sort=availability/);
    await expect(opponentPage.groupHeads).toHaveCount(2);
    await expect(opponentPage.groupHeads.nth(0)).toHaveAccessibleName('Reduced strength (2)');
    await expect(opponentPage.groupHeads.nth(1)).toHaveAccessibleName('Not playable (1)');

    // Switching back restores the ISO-week grouping; a reload keeps the sort.
    await opponentPage.sortBy('Date');
    await expect(opponentPage.groupHeads).toHaveCount(3);
    await expect(page).toHaveURL(/\/opponent\/[^?]+\?opponentCaptainPassword=[^&]+&sort=date$/);
    await page.reload();
    await expect(opponentPage.sortRadio('Date')).toBeChecked();

    await expect(page).toBeAccessible();
  });

  test("takes a date out of the opponent team's vote view and restores it", async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // The opponent player joins and sees the date in their vote view.
    const joinPage = new JoinPage(page);
    await joinPage.goto(session.awayHref);
    await joinPage.join('Opponent Charlie');
    await expect(joinPage.voteGroup(0)).toBeVisible();

    const playerId = await joinPage.storedPlayerId(session.id, 'away');
    const voteUrl = `/join/${session.id}/away/vote?playerId=${playerId}&token=${session.awayToken}`;

    // The captain takes the date out of their own team's poll.
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.toggleOpponentVotable(0);

    // The opponent player's vote view hides the date.
    await page.goto(voteUrl);
    await expect(joinPage.voteGroup(0)).toHaveCount(0);
    await expect(joinPage.noDatesMessage).toBeVisible();

    // Turning it back on restores the date.
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleOpponentVotable(0);
    await page.goto(voteUrl);
    await expect(joinPage.voteGroup(0)).toBeVisible();
  });

  test("a keyboard re-check keeps the focus on its button, whose tooltip names the own side's new Check Time", async ({
    page,
  }) => {
    // The Organizer's check ran when the dates were added, at the suite's pinned time (20.12.2026).
    // Enough dates below the button that the browser's scroll anchoring would follow them.
    const { session } = await EditPage.createSession(page, [
      '2027-01-23T18:00',
      '2027-02-01T20:00',
      '2027-02-02T20:00',
      '2027-02-03T20:00',
      '2027-02-04T20:00',
    ]);
    await setViewport(page, 'phone');
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    // Two days later, 14:05 in Switzerland.
    await setToday(page, '2026-12-22T13:05:00Z');

    await opponentPage.refreshButton.press('Enter');

    await expect(opponentPage.refreshButton).toHaveAccessibleDescription(
      "Re-check your team's schedule on click-tt.ch. Last checked: Tu December 22 2:05 PM 2026.",
    );
    await expect(opponentPage.refreshButton).toBeFocused();
    await expect(opponentPage.refreshButton).toBeInViewport();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Last checked: Tu December 22' }),
    ).toBeVisible();
    await expect(page).toBeAccessible();
  });

  test("shows both teams' Clashes in one chip per date", async ({ page }) => {
    // Scrape-created session (fixture mode): organizer claims the home side
    // (Ostermundigen), the opponent captain sits on the away side (Thun).
    // Organizer-only clash: Port hosts Ostermundigen on 25.01.2027, Thun is
    // free that day. Both-sides clash: Ostermundigen hosts Burgdorf and
    // Solothurn hosts Thun, both on 08.02.2027. click-tt shows these at 00:00,
    // "time not set yet": such a match is a possible clash all day, so the
    // 8:00 PM dates clash, and its line ends with "time not set".
    // Opponent-only clash: Thun hosts Bern on 30.01.2027 13:00. Clean: nothing
    // on 23.01.2027.
    const { session, editPage } = await EditPage.createSession(page, [
      '2027-01-25T20:00',
      '2027-01-23T18:00',
      '2027-02-08T20:00',
      '2027-01-30T12:00',
    ]);

    // Clashing dates arrive auto-deselected; re-enable them so they reach the
    // opponent poll. Chronological rows: 23.01 (0), 25.01 (1), 30.01 (2), 08.02 (3).
    // Each toggle waits for the server-rendered row to offer Hide again, so
    // concurrent full-session saves cannot clobber each other last-write-wins
    // style.
    for (const index of [1, 2, 3]) {
      await editPage.toggleVotable(index);
      await expect(editPage.hideButton(index)).toBeVisible();
    }

    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await expect(opponentPage.dateRows).toHaveCount(4);

    // Four-part date cell on the opponent row.
    await expect(opponentPage.dateCell(2).locator('.date-day')).toContainText('Sa');
    await expect(opponentPage.dateCell(2).locator('.date-num')).toContainText('January 30');
    await expect(opponentPage.dateCell(2).locator('.date-time')).toContainText('12:00 PM');
    await expect(opponentPage.dateCell(2).locator('.date-year')).toContainText('2027');

    // Clean date: neither team has another match.
    await expect(opponentPage.scheduleChip(0)).toHaveAccessibleName(/^No other matches · /);

    // Organizer-only Clash: the popup names the Organizer's team with its
    // match and the own team as clear.
    const organizerRow = opponentPage.dateRows.nth(1);
    await expect(opponentPage.scheduleChip(1)).toHaveAccessibleName(/^1 clash · /);
    await opponentPage.scheduleChip(1).click();
    await expect(organizerRow.getByText('Ostermundigen', { exact: true })).toBeVisible();
    await expect(opponentPage.popupMatches(1)).toHaveText(['vs Port, time not set']);
    await expect(organizerRow.getByText('Thun', { exact: true })).toBeVisible();
    await expect(organizerRow.getByText('No other matches', { exact: true })).toBeVisible();

    // Opponent-only Clash; opening its chip closes the first popup.
    await expect(opponentPage.scheduleChip(2)).toHaveAccessibleName(/^1 clash · /);
    await opponentPage.scheduleChip(2).click();
    await expect(opponentPage.popupMatches(2)).toHaveText(['1:00 PM vs Bern']);
    await expect(opponentPage.popupMatches(1)).toHaveCount(0);

    // Both teams: one chip with both matches, the home team's first.
    await expect(opponentPage.scheduleChip(3)).toHaveAccessibleName(/^2 clashes · /);
    await opponentPage.scheduleChip(3).click();
    await expect(opponentPage.popupMatches(3)).toHaveText([
      'vs Burgdorf, time not set',
      'vs Solothurn, time not set',
    ]);
    await page.keyboard.press('Escape');
    await expect(opponentPage.popupMatches(3)).toHaveCount(0);

    // Screen-reader groups: three clash groups, one clean group.
    await expect(page.getByRole('group', { name: 'Schedule clash' })).toHaveCount(3);
    await expect(page.getByRole('group', { name: 'No other matches' })).toHaveCount(1);

    await expect(page).toBeAccessible();
  });

  test('refreshes the own clash snapshot without touching the organizer side', async ({ page }) => {
    // Scrape-created session (fixture mode): organizer claims the home side
    // (Ostermundigen), the opponent captain sits on the away side (Thun).
    // Clean (23.01), organizer-only clash (25.01), opponent-only (30.01),
    // both-sides (08.02) — the same verified candidate dates as above.
    const { session, editPage } = await EditPage.createSession(page, [
      '2027-01-25T20:00',
      '2027-01-23T18:00',
      '2027-02-08T20:00',
      '2027-01-30T12:00',
    ]);

    // Clashing dates arrive auto-deselected; re-enable them so they reach the
    // opponent poll, waiting for each server-rendered row to offer Hide.
    for (const index of [1, 2, 3]) {
      await editPage.toggleVotable(index);
      await expect(editPage.hideButton(index)).toBeVisible();
    }

    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await expect(opponentPage.dateRows).toHaveCount(4);

    // The re-check button is offered because the opponent side has a team identity.
    await expect(opponentPage.refreshButton).toBeVisible();
    await opponentPage.refreshClashes();

    // Success surfaces the reused refreshed announcement (a visually-hidden
    // live region: assert by id and text rather than by role/visibility).
    await expect(opponentPage.announcement).toContainText('Schedule check refreshed');
    // The own side is refreshed, the Organizer's side keeps its result, and no
    // failure notice renders.
    await expect(opponentPage.scheduleChip(0)).toHaveAccessibleName(/^No other matches · /);
    await expect(opponentPage.scheduleChip(1)).toHaveAccessibleName(/^1 clash · /);
    await expect(opponentPage.scheduleChip(2)).toHaveAccessibleName(/^1 clash · /);
    await expect(opponentPage.scheduleChip(3)).toHaveAccessibleName(/^2 clashes · /);
    await expect(page.getByText('showing the previous results')).toHaveCount(0);

    // The organizer side's snapshot survived the opponent refresh
    // byte-identical: the edit page still shows both matches, and the symmetric
    // votable switch never flipped.
    await editPage.goto(session.editUrl);
    await editPage.scheduleChip(3).click();
    await expect(editPage.popupMatches(3)).toHaveText([
      'vs Burgdorf, time not set',
      'vs Solothurn, time not set',
    ]);
    await page.keyboard.press('Escape');
    for (const index of [1, 2, 3]) {
      await expect(editPage.hideButton(index)).toBeVisible();
    }

    await expect(page).toBeAccessible();
  });
});
