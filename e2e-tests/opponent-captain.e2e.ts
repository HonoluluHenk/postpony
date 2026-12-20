import type { Locator } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage } from './pages';
import type { VoteType } from './pages/JoinPage';

test.describe('Opponent Captain', () => {
  test('manages the own roster, votable and accepted flags within the scoped view', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);

    // The headline names the opponent side (Thun), never the organizer side.
    await expect(opponentPage.heading)
      .toContainText('Thun');
    await expect(page.getByText('Ostermundigen', {exact: false}))
      .toHaveCount(0);

    // Roster: add a player to the opponent team, then remove them.
    await opponentPage.addPlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice'))
      .toBeVisible();

    await opponentPage.removePlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice'))
      .toHaveCount(0);

    // Only the opponent team's tally is shown.
    await expect(opponentPage.teamTally(0))
      .toContainText('Votes team Thun:');

    // Turn the opponent team's Votable off, then back on.
    await opponentPage.toggleOpponentVotable(0);
    await expect(opponentPage.opponentVotableCheckbox(0))
      .not
      .toBeChecked();
    await opponentPage.toggleOpponentVotable(0);
    await expect(opponentPage.opponentVotableCheckbox(0))
      .toBeChecked();

    // Mark a date accepted, then un-mark it.
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.acceptedCheckbox(0))
      .toBeChecked();
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.acceptedCheckbox(0))
      .not
      .toBeChecked();

    // No organizer affordances: propose, votable toggle, or confirm.
    await expect(page.getByRole('button', {name: 'Add proposed date'}))
      .toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Confirm date'}))
      .toHaveCount(0);
    await expect(page.getByRole('button', {name: /^(Hide|Show) · /}))
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('keeps the roster read-only once the postponement is confirmed', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await opponentPage.addPlayer('Opponent Alice');
    await expect(opponentPage.playerItem('Opponent Alice'))
      .toBeVisible();
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.reopenButton())
      .toBeVisible();

    await opponentPage.goto(session.opponentCaptainHref);

    // The player is still listed, but neither removed nor added here any more.
    await expect(opponentPage.playerItem('Opponent Alice'))
      .toBeVisible();
    await expect(page.getByRole('button', {name: 'Remove Opponent Alice'}))
      .toHaveCount(0);
    await expect(opponentPage.playerNameInput)
      .toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Add player'}))
      .toHaveCount(0);
    await expect(page)
      .toBeAccessible();
  });

  test('shows the workflow instructions and remembers their collapsed state across reloads', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);

    // The instructions render open with the four opponent-captain steps.
    const instructions = opponentPage.workflowInstructions;
    await expect(instructions)
      .toHaveAttribute('open', '');
    await expect(instructions.locator('summary'))
      .toHaveText('How it works');
    await expect(instructions.locator('li'))
      .toHaveCount(4);
    // The availability-sort explanation rides along in the block.
    await expect(instructions)
      .toContainText('Tip: sorting by availability');
    // A page section, not a card (cards only around repeated items); same for the status.
    for (const block of [instructions, page.getByText(/^Status: /)
      .locator('..')]) {
      await expect(block)
        .toHaveCSS('border-top-width', '0px');
      await expect(block)
        .toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    }
    // One left edge: the unboxed status chip starts where main does.
    const chipBox = await page.getByText(/^Status: /)
      .boundingBox();
    const mainBox = await page.getByRole('main')
      .boundingBox();
    expect(chipBox?.x)
      .toBeCloseTo(mainBox?.x ?? Number.NaN, 0);

    // Collapse; the closed state survives a reload.
    await instructions.locator('summary')
      .click();
    await expect(instructions)
      .not
      .toHaveAttribute('open');
    await page.reload();
    await expect(opponentPage.workflowInstructions)
      .not
      .toHaveAttribute('open');
  });

  // User decision: once the Organizer confirms, the Opponent Captain's toggles go and "How it works" closes on its note.
  test('locks the toggles and closes "How it works" once a date is confirmed', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toHaveText('Status: Confirmed');

    await opponentPage.goto(session.opponentCaptainHref);

    await expect(page.getByRole('checkbox'))
      .toHaveCount(0);
    await expect(opponentPage.workflowInstructions)
      .not
      .toHaveAttribute('open');
    await expect(opponentPage.workflowInstructions)
      .toContainText('The organizer has confirmed a date. Voting and the roster are closed.');
    await expect(page)
      .toBeAccessible();
  });

  // User decision (ticket 19): in Confirmed the page leads with the result, like the Organizer page.
  test('leads with the confirmed date as the page heading once confirmed', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    // While voting the heading is the own team's name.
    await expect(page.getByRole('heading', {level: 1, name: 'Thun', exact: true}))
      .toBeVisible();
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toHaveText('Status: Confirmed');

    await opponentPage.goto(session.opponentCaptainHref);

    await expect(page.getByRole('heading', {level: 1}))
      .toHaveCount(1);
    await expect(page.getByRole('heading', {level: 1, name: 'Sa January 23 6:00 PM 2027', exact: true}))
      .toBeVisible();
    await expect(page.getByText('Ostermundigen vs Thun', {exact: true}))
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
  });

  // User decision (ticket 27): the Confirmed Opponent page follows the Organizer page's Confirmed view.
  test('shows the confirmed result as the Organizer page does', async ({page}) => {
    const {session, editPage} = await EditPage.createSession(page, ['2027-01-23T18:00', '2027-01-30T18:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toHaveText('Status: Confirmed');
    const fontSize = (heading: Locator): Promise<string> => heading.evaluate((el) => getComputedStyle(el).fontSize);
    const organizerH1 = await fontSize(page.getByRole('heading', {level: 1}));
    const organizerH2 = await fontSize(page.getByRole('heading', {level: 2, name: 'Other proposed dates'}));

    await opponentPage.goto(session.opponentCaptainHref);

    // The date h1 leads with the Organizer page's weight: same h1 and section heading sizes.
    const otherDates = page.getByRole('heading', {level: 2, name: 'Other proposed dates'});
    expect(await fontSize(page.getByRole('heading', {level: 1, name: 'Sa January 23 6:00 PM 2027'})))
      .toBe(organizerH1);
    expect(await fontSize(otherDates))
      .toBe(organizerH2);
    expect(await fontSize(page.getByRole('heading', {level: 2, name: 'Your team roster'})))
      .toBe(organizerH2);
    // The team's tally for the confirmed date sits with the result (the history rows' tallies are still closed).
    await expect(page.getByText('Votes team Thun: 0 (0/0/0)', {exact: true})
      .filter({visible: true}))
      .toHaveCount(1);
    // The confirmed date left the list; the other one is history behind a closed disclosure.
    await expect(page.getByRole('heading', {level: 2, name: 'Proposed dates', exact: true}))
      .toHaveCount(0);
    await expect(page.getByText('January 30', {exact: true}))
      .toBeHidden();
    await otherDates.click();
    await expect(page.getByText('January 30', {exact: true}))
      .toBeVisible();
    await expect(page.getByText('January 23', {exact: true}))
      .toHaveCount(0);
    // Nothing left to change: no schedule re-check, no sort.
    await expect(opponentPage.refreshButton)
      .toHaveCount(0);
    await expect(opponentPage.sortControl)
      .toHaveCount(0);
    await expect(page)
      .toBeAccessible();

    // Phones keep the year, as on the Organizer page.
    await page.setViewportSize({width: 390, height: 844});
    await expect(opponentPage.dateRows.first()
      .getByText('2027', {exact: true}))
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
  });

  // Ticket 27: a tab opened while voting picks up the Confirmed head and note on its next swap.
  test('replaces the Voting steps in a stale tab once the Organizer confirms', async ({page, context}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-23T18:00', '2027-01-30T18:00']);
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    const organizerTab = await context.newPage();
    const organizerPage = new EditPage(organizerTab);
    await organizerPage.goto(session.editUrl);
    await organizerPage.confirmDate(0);
    await expect(organizerPage.status)
      .toHaveText('Status: Confirmed');
    await organizerTab.close();

    await opponentPage.sortBy('Availability');

    await expect(page.getByRole('heading', {level: 1, name: 'Sa January 23 6:00 PM 2027'}))
      .toBeVisible();
    await expect(opponentPage.workflowInstructions)
      .toContainText('The organizer has confirmed a date. Voting and the roster are closed.');
    await expect(opponentPage.workflowInstructions.getByRole('listitem'))
      .toHaveCount(0);
  });

  test('sorts the proposed dates by availability and keeps the sort across a mutation', async ({page}) => {
    const {session} = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-21T20:00',
      '2027-01-28T20:00',
    ]);

    // Two opponent-side players vote so the default format (2–3 players) has
    // playable dates: the first two reach two available, the third none.
    const joinPage = new JoinPage(page);
    const voteAs = async (name: string, votes: VoteType[]): Promise<void> => {
      await page.evaluate(
        (sid) => {
          localStorage.removeItem(`postpony-player-${sid}-away`);
        },
        session.id,
      );
      await joinPage.goto(session.awayHref);
      await joinPage.join(name);
      for (const [i, vote] of votes.entries()) {
        await joinPage.castVote(i, vote);
      }
    };
    await voteAs('Alice', ['Yes', 'Yes', 'No']);
    await voteAs('Bob', ['Yes', 'IfNecessary', 'No']);

    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);

    // Default Date sort: one ISO-week group per date.
    await expect(opponentPage.sortRadio('Date'))
      .toBeChecked();
    await expect(opponentPage.groupHeads)
      .toHaveCount(3);

    // Availability sort: two available dates rank reduced strength, the
    // unplayable one follows; dates stay ascending within each band.
    await opponentPage.sortBy('Availability');
    await expect(opponentPage.sortRadio('Availability'))
      .toBeChecked();
    await expect(page)
      .toHaveURL(/sort=availability/);
    await expect(opponentPage.groupHeads)
      .toHaveCount(2);
    await expect(opponentPage.groupHeads.nth(0))
      .toHaveAccessibleName('Reduced strength (2)');
    await expect(opponentPage.groupHeads.nth(1))
      .toHaveAccessibleName('Not playable (1)');

    // A mutation (accepted toggle) recovers the sort from the current URL.
    await opponentPage.toggleAccepted(0);
    await expect(opponentPage.sortRadio('Availability'))
      .toBeChecked();
    await expect(page)
      .toHaveURL(/sort=availability/);
    await expect(opponentPage.groupHeads)
      .toHaveCount(2);
    await expect(opponentPage.groupHeads.nth(0))
      .toHaveAccessibleName('Reduced strength (2)');
    await expect(opponentPage.groupHeads.nth(1))
      .toHaveAccessibleName('Not playable (1)');

    // Switching back restores the ISO-week grouping; a reload keeps the sort.
    await opponentPage.sortBy('Date');
    await expect(opponentPage.groupHeads)
      .toHaveCount(3);
    await expect(page)
      .toHaveURL(/\/opponent\/[^?]+\?opponentCaptainPassword=[^&]+&sort=date$/);
    await page.reload();
    await expect(opponentPage.sortRadio('Date'))
      .toBeChecked();

    await expect(page)
      .toBeAccessible();
  });

  test('takes a date out of the opponent team\'s vote view and restores it', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // The opponent player joins and sees the date in their vote view.
    const joinPage = new JoinPage(page);
    await joinPage.goto(session.awayHref);
    await joinPage.join('Opponent Charlie');
    await expect(joinPage.voteGroup(0))
      .toBeVisible();

    const playerId = await page.evaluate(
      (sid) => localStorage.getItem(`postpony-player-${sid}-away`),
      session.id,
    );
    const voteUrl = `/join/${session.id}/away/vote?playerId=${playerId}&token=${session.awayToken}`;

    // The captain takes the date out of their own team's poll.
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await opponentPage.toggleOpponentVotable(0);

    // The opponent player's vote view hides the date.
    await page.goto(voteUrl);
    await expect(joinPage.voteGroup(0))
      .toHaveCount(0);
    await expect(joinPage.noDatesMessage)
      .toBeVisible();

    // Turning it back on restores the date.
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleOpponentVotable(0);
    await page.goto(voteUrl);
    await expect(joinPage.voteGroup(0))
      .toBeVisible();

    await expect(page)
      .toBeAccessible();
  });

  test('shows the own clash lines and clean chip while hiding organizer-side info', async ({page}) => {
    // Scrape-created session (fixture mode): organizer claims the home side
    // (Ostermundigen), the opponent captain sits on the away side (Thun).
    // Organizer-only clash: Port hosts Ostermundigen on 25.01.2027, Thun is
    // free that day. Both-sides clash: Ostermundigen hosts Burgdorf and
    // Solothurn hosts Thun, both on 08.02.2027. click-tt shows these at 00:00,
    // "time not set yet": such a game is a possible clash all day, so the
    // 8:00 PM dates clash, and its line ends with "time not set".
    // Opponent-only clash: Thun hosts Bern on 30.01.2027 13:00. Clean: nothing
    // on 23.01.2027.
    const {session, editPage} = await EditPage.createSession(page, [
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
      await expect(editPage.hideButton(index))
        .toBeVisible();
    }

    // The edit page shows both sides: the both-sides date carries a Home and
    // an Away line, the organizer-only date its Home line.
    await expect(editPage.proposedDateList.getByText('Team schedule clash (home): vs Burgdorf, time not set'))
      .toBeVisible();
    await expect(editPage.proposedDateList.getByText('Team schedule clash (away): vs Solothurn, time not set'))
      .toBeVisible();
    await expect(editPage.proposedDateList.getByText('Team schedule clash (home): vs Port, time not set'))
      .toBeVisible();
    await expect(editPage.proposedDateList.getByText('Team schedule clash (away): 1:00 PM vs Bern'))
      .toBeVisible();

    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await expect(opponentPage.dateRows)
      .toHaveCount(4);

    // Four-part date cell on the opponent row.
    await expect(opponentPage.dateCell(2)
      .locator('.date-day'))
      .toContainText('Sa');
    await expect(opponentPage.dateCell(2)
      .locator('.date-num'))
      .toContainText('January 30');
    await expect(opponentPage.dateCell(2)
      .locator('.date-time'))
      .toContainText('12:00 PM');
    await expect(opponentPage.dateCell(2)
      .locator('.date-year'))
      .toContainText('2027');

    // Opponent-only clash: the Organizer page's chip, naming the Opponent
    // Captain's own (away) side, inside the row the screen reader calls a clash.
    const clashGroups = page.getByRole('group', {name: 'Schedule clash'});
    await expect(clashGroups.getByText('Team schedule clash (away): 1:00 PM vs Bern', {exact: true}))
      .toBeVisible();

    // Clean date: the clean chip.
    await expect(opponentPage.dateChips(0))
      .toContainText('No other games');

    // Both-sides date: exactly the opponent side's line.
    await expect(opponentPage.clashChips(3))
      .toHaveCount(1);
    await expect(clashGroups.getByText('Team schedule clash (away): vs Solothurn, time not set', {exact: true}))
      .toBeVisible();
    await expect(page.getByText('vs Burgdorf'))
      .toHaveCount(0);

    // Organizer-only date: the opponent side is checked-clean, so it shows
    // the clean chip — and none of the organizer side's clash info.
    await expect(opponentPage.dateChips(1))
      .toContainText('No other games');
    await expect(page.getByText('vs Port'))
      .toHaveCount(0);

    // No organizer-side info anywhere: no team name, no home-side chip.
    await expect(page.getByText('Ostermundigen', {exact: false}))
      .toHaveCount(0);
    await expect(page.getByText('(home)', {exact: false}))
      .toHaveCount(0);

    // Screen-reader groups: two clash groups, two clean groups.
    await expect(page.getByRole('group', {name: 'Schedule clash'}))
      .toHaveCount(2);
    await expect(page.getByRole('group', {name: 'No other games'}))
      .toHaveCount(2);

    await expect(page)
      .toBeAccessible();
  });

  test('refreshes the own clash snapshot without touching the organizer side', async ({page}) => {
    // Scrape-created session (fixture mode): organizer claims the home side
    // (Ostermundigen), the opponent captain sits on the away side (Thun).
    // Clean (23.01), organizer-only clash (25.01), opponent-only (30.01),
    // both-sides (08.02) — the same verified candidate dates as above.
    const {session, editPage} = await EditPage.createSession(page, [
      '2027-01-25T20:00',
      '2027-01-23T18:00',
      '2027-02-08T20:00',
      '2027-01-30T12:00',
    ]);

    // Clashing dates arrive auto-deselected; re-enable them so they reach the
    // opponent poll, waiting for each server-rendered row to offer Hide.
    for (const index of [1, 2, 3]) {
      await editPage.toggleVotable(index);
      await expect(editPage.hideButton(index))
        .toBeVisible();
    }

    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await expect(opponentPage.dateRows)
      .toHaveCount(4);

    // The re-check button is offered because the opponent side has a team identity.
    await expect(opponentPage.refreshButton)
      .toBeVisible();
    await opponentPage.refreshClashes();

    // Success surfaces the reused refreshed announcement (a visually-hidden
    // live region: assert by id and text rather than by role/visibility).
    await expect(opponentPage.announcement)
      .toContainText('Schedule check refreshed');
    // The refreshed snapshot keeps the scoping: the both-sides date shows
    // exactly the opponent side's line, the clean date its clean chip, and no
    // failure notice renders.
    await expect(opponentPage.clashChips(3))
      .toHaveCount(1);
    await expect(opponentPage.clashChips(3))
      .toHaveText('Team schedule clash (away): vs Solothurn, time not set');
    await expect(opponentPage.dateChips(0))
      .toContainText('No other games');
    await expect(opponentPage.clashChips(2))
      .toHaveText('Team schedule clash (away): 1:00 PM vs Bern');
    await expect(page.getByText('showing the previous results'))
      .toHaveCount(0);

    // The organizer side's snapshot survived the opponent refresh
    // byte-identical: the edit page still shows both lines, and the symmetric
    // votable switch never flipped.
    await editPage.goto(session.editUrl);
    await expect(editPage.proposedDateList.getByText('Team schedule clash (home): vs Burgdorf, time not set'))
      .toBeVisible();
    await expect(editPage.proposedDateList.getByText('Team schedule clash (away): vs Solothurn, time not set'))
      .toBeVisible();
    for (const index of [1, 2, 3]) {
      await expect(editPage.hideButton(index))
        .toBeVisible();
    }

    await expect(page)
      .toBeAccessible();
  });
});
