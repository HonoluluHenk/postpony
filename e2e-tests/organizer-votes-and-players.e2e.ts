import { expect, test } from './fixtures';
import { EditPage, JoinPage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport } from './viewports';

/**
 * Two dates; on the Organizer's team (Ostermundigen) Alice votes Yes then If necessary,
 * on the Opponent's team (Thun) Olga votes No on the first date. The three scraped
 * players of each team never vote, so they have not joined.
 */
async function sessionWithVotes(
  page: Parameters<typeof EditPage.createSession>[0],
): Promise<EditPage> {
  const { editPage, session } = await EditPage.createSession(page, [
    '2027-01-23T18:00',
    '2027-01-30T18:00',
  ]);
  const joinPage = new JoinPage(page);
  await joinPage.goto(session.homeHref);
  await joinPage.join('Alice');
  await joinPage.castVote(0, 'Yes');
  await joinPage.castVote(1, 'IfNecessary');
  await joinPage.goto(session.awayHref);
  await joinPage.join('Olga');
  await joinPage.castVote(0, 'No');
  await editPage.goto(session.editUrl);
  return editPage;
}

test.describe('Organizer page: votes and players', () => {
  test('the dots line counts the own team and expands to its players and votes with the keyboard', async ({
    page,
  }) => {
    const editPage = await sessionWithVotes(page);
    const summary = editPage.ownTeamVotesSummary(0);

    // The count and the text alternative of the dots (one per own-team player).
    await expect(summary).toHaveText(/Your team votes\s*1 yes, 0 if necessary, 0 no\s*1\/4 voted/);
    await expect(editPage.ownTeamVoteItems(0).first()).toBeHidden();

    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(editPage.ownTeamVoteItems(0)).toHaveCount(4);
    await expect(editPage.ownTeamVoteItems(0).filter({ hasText: 'Alice' })).toHaveText('Alice Yes');
    await expect(editPage.ownTeamVoteItems(0).filter({ hasText: 'not joined' })).toHaveCount(3);
    // The Opponent's votes by name stay out of the row.
    await expect(editPage.proposedDateRows.nth(0)).not.toContainText('Olga');

    await expect(page).toBeAccessible();

    await page.keyboard.press('Enter');
    await expect(editPage.ownTeamVoteItems(0).first()).toBeHidden();
  });

  test('"Votes by player" opens to a date-by-player table per team, also on a phone', async ({
    page,
  }) => {
    const editPage = await sessionWithVotes(page);
    await expect(editPage.votesByPlayer).not.toHaveAttribute('open');

    for (const width of ['phone', 'desktop'] as const) {
      await setViewport(page, width);
      await page.reload();
      await editPage.openDisclosure(editPage.votesByPlayer);

      const own = editPage.votesTable('Ostermundigen');
      const opponent = editPage.votesTable('Thun');
      await expect(own.getByRole('row')).toHaveCount(3);
      await expect(own.getByRole('columnheader', { name: 'Alice', exact: true })).toBeVisible();
      await expect(own.getByRole('columnheader', { name: /\(not joined\)$/ })).toHaveCount(3);
      await expect(own.getByRole('rowheader', { name: 'Sa, Jan 23, 2027, 6:00 PM' })).toBeVisible();
      // Four players on two dates: Alice's two votes, six empty cells.
      await expect(own.getByRole('cell', { name: 'Yes', exact: true })).toHaveCount(1);
      await expect(own.getByRole('cell', { name: 'If necessary', exact: true })).toHaveCount(1);
      await expect(own.getByRole('cell', { name: 'No vote', exact: true })).toHaveCount(6);

      await expect(opponent.getByRole('columnheader', { name: 'Olga', exact: true })).toBeVisible();
      await expect(opponent.getByRole('cell', { name: 'No', exact: true })).toHaveCount(1);

      if (width === 'phone') {
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          ),
        ).toBe(true);
        // The whole table fits the column: no sideways scrolling inside it either.
        expect(
          await own.evaluate((table) => table.getBoundingClientRect().right <= window.innerWidth),
        ).toBe(true);
      }
      await expect(page).toBeAccessible();
    }
  });

  test('"Players" is closed at the bottom; adding a player keeps it open and lists the name', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    const players = editPage.playersDisclosure;

    await expect(players).not.toHaveAttribute('open');
    const playersBox = await players.boundingBox();
    const votesBox = await editPage.votesByPlayer.boundingBox();
    expect(playersBox?.y).toBeGreaterThan(votesBox?.y ?? Infinity);

    await editPage.openDisclosure(players);
    // Named and ordered like "Votes by player": the own team first.
    await expect(players.getByRole('heading', { level: 3 })).toHaveText(['Ostermundigen', 'Thun']);
    const addButtons = players.getByRole('button', { name: 'Add player' });
    await expect(addButtons).toHaveCount(2);
    await expect(players.getByLabel('New player name')).toHaveCount(2);
    expect(await filledButtonNames(page)).not.toContain('Add player');

    await editPage.addPlayer('Zoe', 'Thun');
    await expect(editPage.clipboardStatus).toHaveText('Player added');
    await expect(players).toHaveAttribute('open');
    await expect(editPage.playerList('Thun')).toContainText('Zoe');

    // An empty name is refused at the field, before anything is sent.
    await editPage.addPlayer('');
    expect(
      await players
        .getByLabel('New player name')
        .first()
        .evaluate((input: HTMLInputElement) => input.validity.valueMissing),
    ).toBe(true);
    await expect(editPage.playerList('Ostermundigen').getByRole('listitem')).toHaveCount(3);

    // A blank name gets past the browser but not the server.
    await editPage.addPlayer('   ');
    await expect(players.getByRole('alert')).toHaveText('Player name is required');
    await expect(players).toHaveAttribute('open');
    await expect(editPage.playerList('Ostermundigen').getByRole('listitem')).toHaveCount(3);

    await expect(page).toBeAccessible();
  });

  test('a name already on the team is refused at the field, and focus stays on "Add player"', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-23T18:00']);
    await editPage.addPlayer('Anna Meier');
    await expect(editPage.playerItem('Anna Meier')).toHaveCount(1);

    await editPage.addPlayer('anna meier');

    const players = editPage.playersDisclosure;
    await expect(players.getByRole('alert')).toHaveText('Player name is already on this team');
    await expect(players).toHaveAttribute('open');
    const nameInput = editPage.playerNameInput();
    await expect(nameInput).toHaveValue('anna meier');
    await expect(nameInput).toHaveAttribute('aria-invalid', 'true');
    await expect(nameInput).toHaveAccessibleDescription('Player name is already on this team');
    await expect(editPage.addPlayerButton()).toBeFocused();
    // The three scraped players and Anna Meier.
    await expect(editPage.playerList('Ostermundigen').getByRole('listitem')).toHaveCount(4);
    await expect(page).toBeAccessible();
  });
});
