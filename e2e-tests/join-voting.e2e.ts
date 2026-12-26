import type { Locator, Page, Request } from '@playwright/test';
import { type Box, boxOf, expectNoOverlap, overlaps } from './box-of';
import { enlargeText } from './enlarge-text';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport, viewports } from './viewports';
import { waitForIdle } from './wait-for-idle';

// The match every EditPage.createSession session is about.
const MATCHUP = 'Ostermundigen vs Thun';
// The original match date in the Organizer head's format; the fixture match has
// no time yet (click-tt shows 00:00), so the head shows its date alone, which
// tells it apart from the Proposed Dates on the same day.
const ORIGINAL_DATE = /^Th January 14 2027$/;

// Pulls one `vote-<dateId>=<choice>` link out of an exported .ics, proving the
// external contract a calendar client consumes. Unfolds RFC 5545 line folding
// (`\r\n ` continuations) so a link split at a 75-octet boundary still matches.
function extractVoteLink(body: string, choice: 'Yes' | 'IfNecessary' | 'No'): string {
  const unfolded = body.replace(/\r\n /g, '');
  const match = new RegExp(`https:\\/\\/\\S+?vote-[^&=]+=${choice}`).exec(unfolded);
  if (!match) {
    throw new Error(`no ${choice} vote link found in calendar export`);
  }
  return match[0];
}

test.describe('Join and Voting', () => {
  test('shows inline validation error when submitting empty join form', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // Submit empty form with no name selection
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.continueButton.click();

    // Error should be visible, focusable, and have alert role
    const error = page
      .getByRole('alert')
      .filter({ hasText: 'Select your name or enter a new one.' });
    await expect(error).toBeVisible();

    await expect(page).toBeAccessible();
  });

  test('error state: the radios read the player names only, the error names the fix', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    // Back to the register step with Alice listed, then continue without a choice.
    await joinPage.switchPlayerLink.click();
    await joinPage.continueButton.click();

    const names = page.getByRole('group', { name: 'Select your name' });
    // A screen reader announces the name alone, not the icon's ligature text.
    await expect(names.getByRole('radio', { name: 'Alice', exact: true })).toHaveCount(1);
    await expect(names.getByRole('radio', { name: 'radio_button' })).toHaveCount(0);
    await expect(
      page.getByRole('alert').getByText('Select your name or enter a new one.', { exact: true }),
    ).toBeVisible();
    // The field's label says it all; no extra "Not in the list?" line.
    await expect(page.getByText('Not in the list?')).toHaveCount(0);
    await expect(joinPage.playerNameInput).toBeVisible();
    // Focus lands on the first invalid control, not <body>; the name list, not
    // only the text field, is marked invalid and described by the error.
    await expect(names.getByRole('radio').first()).toBeFocused();
    await expect(names).toHaveAttribute('aria-invalid', 'true');
    await expect(names).toHaveAccessibleDescription('Select your name or enter a new one.');
    await expect(joinPage.playerNameInput).toHaveAttribute('aria-invalid', 'true');
  });

  test('typing a name already on the roster joins as that player', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Anna Meier');
    const playerId = await joinPage.storedPlayerId(session.id, 'home');
    await joinPage.switchPlayerLink.click();

    await joinPage.join('anna meier');

    // The heading shows the roster's spelling, not what was typed.
    await expect(joinPage.voteHeadingOf('Anna Meier')).toBeVisible();
    expect(await joinPage.storedPlayerId(session.id, 'home')).toBe(playerId);
    await joinPage.switchPlayerLink.click();
    await expect(page.getByRole('radio', { name: 'Anna Meier' })).toHaveCount(1);
  });

  test('lets a new player join, cast and change a vote', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // Step 1: identify with a brand-new name.
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // Step 2: cast a vote — a radio change posts the form directly. beer.css
    // visually hides the radio input, so we toggle it via its label text
    // (scoped to the form to avoid the summary table headers).
    await joinPage.castVote(0, 'Yes');

    await expect(joinPage.voteRadio('Yes')).toBeChecked();

    // A vote save swaps only #vote-region, so the heading still names the Participant.
    await expect(joinPage.voteHeadingOf('Alice')).toBeVisible();

    // Change the vote; the new radio click submits again.
    await joinPage.castVote(0, 'No');

    await expect(joinPage.voteRadio('No')).toBeChecked();
    await expect(joinPage.voteRadio('Yes')).not.toBeChecked();
  });

  test('restores focus to the changed radio after the save swap without scrolling', async ({
    page,
  }) => {
    await setViewport(page, 'desktop', { height: 400 });
    const dates: [string, ...string[]] = [
      '2027-01-14T20:00',
      '2027-01-15T20:00',
      '2027-01-16T20:00',
      '2027-01-17T20:00',
      '2027-01-18T20:00',
      '2027-01-19T20:00',
    ];
    const { session } = await EditPage.createSession(page, dates);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // The last date sits below the 400px fold, so the browser scrolls to it
    // before the click. Scroll back to the top before the debounced save lands:
    // the preventScroll focus restore must not scroll the radio back into view.
    await page.waitForLoadState('load');
    const group = joinPage.voteGroup(5);
    const saved = joinPage.waitForVoteSave();
    await group.getByText('No', { exact: true }).click();
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    // Assert on the swapped-in region, not the pre-save DOM.
    await saved;

    await expect(group.getByRole('radio', { name: 'No' })).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    // Wait for the focused choice's tooltip fade before measuring contrast.
    await expect(page.getByRole('tooltip', { name: "I don't have time" })).toHaveCSS(
      'opacity',
      '1',
    );
    await expect(page).toBeAccessible();
  });

  test('set-all buttons fill every date, overwrite earlier picks, and save directly', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-21T18:30',
    ]);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // A hand-picked vote is overwritten by set-all in the same click that submits.
    await joinPage.castVote(0, 'Yes');
    await joinPage.setAllVotes('IfNecessary');
    for (const radio of await joinPage.voteRadio('IfNecessary').all()) {
      await expect(radio).toBeChecked();
    }

    // The reload echoes both saved votes — one per date.
    for (const row of await joinPage
      .voteSummaryTable()
      .getByRole('rowgroup')
      .last()
      .getByRole('row')
      .all()) {
      await expect(row.getByRole('cell').nth(2)).toHaveText('1'); // if necessary
    }

    // Re-run with No — overwrites the previous vote and submits again.
    await joinPage.setAllVotes('No');
    for (const radio of await joinPage.voteRadio('No').all()) {
      await expect(radio).toBeChecked();
    }
    for (const row of await joinPage
      .voteSummaryTable()
      .getByRole('rowgroup')
      .last()
      .getByRole('row')
      .all()) {
      await expect(row.getByRole('cell').nth(3)).toHaveText('1'); // no
    }
  });

  test('announces the set-all buttons by their full accessible name and the save as a status', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-21T18:30',
    ]);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // Screen readers hear what each set-all button does, not just "Yes".
    for (const name of ['Set all: Yes', 'Set all: If necessary', 'Set all: No']) {
      await expect(
        joinPage.setAllControls.getByRole('button', { name, exact: true }),
      ).toBeVisible();
    }
    // The visible text stays the short vote label.
    await expect(
      joinPage.setAllControls.getByRole('button', { name: 'Set all: Yes', exact: true }),
    ).toHaveText('Yes');

    // Both weeks share one venue: a chip named after the first week, beside a
    // heading that holds the week only.
    await expect(joinPage.voteForm.getByRole('button', { name: /^\(1\) / })).toHaveAccessibleName(
      '(1) Turnhalle orange · Week 2',
    );
    await expect(
      joinPage.voteForm.getByRole('heading', { name: /^Week 2\s*Jan 11 – Jan 17$/ }),
    ).toBeVisible();
    // The per-date radio groups are named by their date.
    for (const legend of ['January 14', 'January 21']) {
      await expect(joinPage.voteForm.getByRole('group', { name: legend })).toBeVisible();
    }

    // A routine save is announced politely as a status, not as an alert.
    await joinPage.setAllVotes('Yes');
    await expect(joinPage.savedMessage).toBeVisible();

    await expect(page).toBeAccessible();
  });

  test("a date's Venue chip opens the address and saves no vote", async ({ page }) => {
    // Two venues in one week, so each date names its own.
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await editPage.openAddDates();
    await editPage.addDateVenueSelect.selectOption('2');
    await editPage.addProposedDate('2027-01-15T20:00');
    await expect(editPage.proposedDateRows).toHaveCount(2);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    const savedVotes: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST') {
        savedVotes.push(request.postData() ?? '');
      }
    });

    const chip = joinPage.dateVenueChip(0);
    await expect(chip).toHaveAccessibleName('(1) Turnhalle orange · Th January 14 8:00 PM 2027');
    const address = joinPage.voteGroup(0).getByText('Dennigkofenweg 169');
    await expect(address).toBeHidden();
    await chip.click();
    await expect(address).toBeVisible();
    await expect(page).toBeAccessible();
    await chip.click();
    await expect(address).toBeHidden();

    // The next save is the vote on the other date, and it is the only one.
    await joinPage.castVote(1, 'Yes');
    expect(savedVotes).toHaveLength(1);
    await expect(joinPage.voteGroup(1).getByRole('radio', { name: 'Yes' })).toBeChecked();
    await expect(joinPage.voteGroup(0).getByRole('radio', { checked: true })).toHaveCount(0);
  });

  test('phone, German: dates read like the head, Set all fits one line, tooltips stay on screen, a compact summary', async ({
    page,
  }) => {
    await setViewport(page, 'phone');
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-15T20:00',
      '2027-01-21T20:00',
    ]);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.switchLanguage('de-CH');
    await page.getByLabel('Oder gib deinen Namen ein').fill('Dora');
    await page.getByRole('button', { name: 'Weiter' }).click();
    const voteForm = page.getByRole('form', { name: 'Über vorgeschlagene Termine abstimmen' });
    await expect(voteForm).toBeVisible();

    // One date format: each date's group and summary row read like the head's original date.
    await expect(page.getByText('Do 14. Januar 2027', { exact: true })).toBeVisible();
    await expect(voteForm.getByRole('group', { name: 'Do 14. Januar 20:00 2027' })).toBeVisible();
    const summary = page.getByRole('table', { name: 'Abstimmungsübersicht' });
    await expect(summary.getByRole('row', { name: /Do 14\. Januar 20:00 2027/ })).toBeVisible();

    // The venue shows once for two weeks at the same hall.
    await expect(voteForm.getByText('(1) Turnhalle orange')).toHaveCount(1);

    // The three Set all buttons share one line.
    const setAll = page.getByRole('group', { name: 'Alle Termine umstellen', exact: true });
    const tops = await Promise.all(
      ['Alle: Ja', 'Alle: Notfalls', 'Alle: Nein'].map(
        async (name) => (await setAll.getByRole('button', { name, exact: true }).boundingBox())?.y,
      ),
    );
    expect(new Set(tops).size).toBe(1);

    // A choice's tooltip opens fully on screen.
    const yes = voteForm
      .getByRole('group', { name: 'Do 14. Januar 20:00 2027' })
      .getByRole('radio', { name: 'Ja' });
    await yes.focus();
    const tooltip = page.getByRole('tooltip').filter({ visible: true });
    await expect(tooltip).toHaveCSS('opacity', '1');
    const box = await tooltip.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(viewports.phone.width);

    // The summary stays a real table, one row per date (it stacked to ~850 px).
    await expect(summary.getByRole('columnheader')).toHaveText([
      'Datum & Uhrzeit',
      'Ja',
      'Notfalls',
      'Nein',
    ]);
    await expect(summary.getByRole('row')).toHaveCount(4);
    expect((await summary.boundingBox())?.height).toBeLessThan(300);
    await expect(page).toBeAccessible();
  });

  test('smallest phone, touch: a tap on "No" right after "Yes" goes through the open tooltip', async ({
    newContext,
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const context = await newContext({
      viewport: viewports.phoneSmall,
      hasTouch: true,
      isMobile: true,
    });
    const touchPage = await context.newPage();
    const joinPage = await new JoinPage(touchPage).goto(session.homeHref);
    await joinPage.join('Alice');
    await touchPage.waitForLoadState('load');
    // At a point, like a finger: `tap()` would wait until nothing covers the option.
    const tap = async (vote: string): Promise<void> => {
      const box = await boxOf(joinPage.voteGroup(0).getByText(vote, { exact: true }));
      await touchPage.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };

    await tap('Yes');
    await expect(touchPage.getByRole('tooltip', { name: 'Yes, I have time' })).toHaveCSS(
      'opacity',
      '1',
    );
    await tap('No');

    await expect(joinPage.voteRadio('No')).toBeChecked();
    await expect(joinPage.savedMessage).toBeVisible();
  });

  test("keyboard focus reveals a date choice's tooltip", async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // beer.css shows .tooltip only on :hover; the vote form revives it on
    // keyboard focus (the .vote-option wrapper uses :focus-within). Beer hides
    // the native radio visually but keeps it focusable, so .focus() works.
    const group = joinPage.voteGroup(0);
    const tooltip = group.locator('.tooltip').first();
    await group.getByRole('radio', { name: 'Yes' }).focus();
    await expect(tooltip).toBeVisible();
    // toBeVisible ignores opacity, so assert the beer.css fade-in actually ran
    // (toHaveCSS retries past the transition).
    await expect(tooltip).toHaveCSS('opacity', '1');

    // Moving focus hides the tooltip again.
    await page.keyboard.press('Tab');
    await expect(tooltip).toBeHidden();
  });

  test("the hovered choice's tooltip replaces the focused one's, never both at once", async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    const group = joinPage.voteGroup(0);
    await group.getByRole('radio', { name: 'Yes' }).focus();
    await expect(group.getByRole('tooltip', { name: 'Yes, I have time' })).toHaveCSS(
      'opacity',
      '1',
    );
    await group.getByText('No', { exact: true }).hover();
    await expect(group.getByRole('tooltip', { name: "I don't have time" })).toHaveCSS(
      'opacity',
      '1',
    );
    await expect(group.getByRole('tooltip', { name: 'Yes, I have time' })).toBeHidden();
  });

  test('remembers the player on return visits via localStorage', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Bob');
    // Leaving before the vote page has stored the player would leave nothing to redirect by.
    await joinPage.storedPlayerId(session.id, 'home');

    // Revisiting the plain join link auto-redirects to the vote step for the stored player.
    await page.goto(session.homeHref);
    await page.waitForURL(/\/vote\?playerId=.+/);
    await expect(joinPage.voteHeadingOf('Bob')).toBeVisible();
  });

  test('lets a participant switch to vote as someone else', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await joinPage.castVote(0, 'Yes');

    // Switching drops the device identity and lands on the register step —
    // not a bounce back to Alice's vote page.
    await joinPage.switchPlayerLink.click();
    await expect(joinPage.playerNameInput).toBeVisible();

    // A second player registers from the same device and votes differently.
    await joinPage.join('Bob');
    await expect(joinPage.voteHeadingOf('Bob')).toBeVisible();
    await joinPage.castVote(0, 'IfNecessary');

    // Both participants' votes count in the shared tally.
    const tally = joinPage.voteSummaryTable().getByRole('rowgroup').last().getByRole('row').first();
    await expect(tally.getByRole('cell').nth(1)).toHaveText('1'); // Alice's yes
    await expect(tally.getByRole('cell').nth(2)).toHaveText('1'); // Bob's if necessary

    // After the vote save the switch control is still offered; a picked name is in the
    // heading, above that Participant's own Vote.
    await joinPage.switchPlayerLink.click();
    await joinPage.pick('Alice');
    await expect(joinPage.voteHeadingOf('Alice')).toBeVisible();
    await expect(joinPage.voteRadio('Yes')).toBeChecked();
  });

  const VOTE_HEAD_TEXTS = {
    'en-US': { heading: 'Availability of', control: 'Not you? Vote as someone else' },
    'de-CH': { heading: 'Verfügbarkeit von', control: 'Nicht du? Als jemand anderes abstimmen' },
  } as const;

  for (const { kind, name, locales } of [
    {
      kind: 'a long name',
      name: 'Maximiliane Alexandra von Hohenstein-Wittgenstein zu Oberdorf',
      locales: ['en-US', 'de-CH'],
    },
    {
      kind: 'a long name without spaces',
      name: 'Wolfeschlegelsteinhausenbergerdorff'.repeat(2),
      locales: ['en-US', 'de-CH'],
    },
    { kind: 'an ordinary name in German', name: 'Anna Meier', locales: ['de-CH'] },
  ] as const) {
    test(`phone: ${kind} is shown in full above the switch control`, async ({ page }) => {
      await setViewport(page, 'phone');
      const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.join(name);

      for (const locale of locales) {
        const text = VOTE_HEAD_TEXTS[locale];
        await joinPage.switchLanguage(locale);
        const title = page.getByRole('heading', {
          level: 2,
          name: `${text.heading} ${name}`,
          exact: true,
        });
        const link = page.getByRole('link', { name: text.control, exact: true });
        await expect(title).toBeVisible();
        // The web font moves the texts when it arrives: measure after it.
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect(async () => {
          // The page column clips what overflows it, so the heading itself is measured.
          const fits = await title.evaluate(
            (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
          );
          expect(fits).toBe(true);
          const titleBox = await boxOf(title);
          const linkBox = await boxOf(link);
          expect(linkBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
          for (const box of [titleBox, linkBox]) {
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewports.phone.width);
          }
        }).toPass({ timeout: 10_000 });
      }
    });
  }

  test('desktop: the switch control shares the line of a short name', async ({ page }) => {
    await setViewport(page, 'desktop');
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Anna Meier');

    // The web font moves the texts when it arrives: measure after it.
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect(async () => {
      const titleBox = await boxOf(joinPage.voteHeadingOf('Anna Meier'));
      const linkBox = await boxOf(joinPage.switchPlayerLink);
      expect(linkBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
      expect(linkBox.y).toBeLessThan(titleBox.y + titleBox.height);
    }).toPass({ timeout: 10_000 });
  });

  test('offers no switch control once the session is confirmed', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    // The confirm posts via HTMX; wait until the server has actually locked it.
    await expect(editPage.status).toContainText('Confirmed');

    // The plain join link renders the confirmed view — no register step, no vote.
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await expect(joinPage.confirmedInfo).toBeVisible();

    await expect(joinPage.switchPlayerLink).toHaveCount(0);
  });

  test('shows a message when no dates are proposed yet', async ({ page }) => {
    // The join link exists only once a date did; deleting it leaves none.
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await editPage.deleteProposedDate(0);
    await expect(editPage.proposedDateRows).toHaveCount(0);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Carol');

    await expect(joinPage.noDatesMessage).toBeVisible();
    await expect(joinPage.voteHeadingOf('Carol')).toBeVisible();
    await expect(joinPage.switchPlayerLink).toBeVisible();
    await expect(joinPage.setAllControls).toHaveCount(0);

    await expect(page).toBeAccessible();
  });

  test('rejects an invalid invitation token', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const response = await page.goto(`/join/${session.id}/home?token=WRONG`);
    expect(response?.status()).toBe(403);
    await expect(page.getByRole('heading', { name: 'Error', level: 1 })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Invalid or missing invitation token');
  });

  test('rejects an invalid team parameter', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const response = await page.goto(`/join/${session.id}/spectator?token=${session.homeToken}`);
    expect(response?.status()).toBe(400);
    await expect(page.getByRole('alert')).toContainText('Invalid team');
  });

  test("rejects the other team's password on the home path", async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const response = await page.goto(`/join/${session.id}/home?token=${session.awayToken}`);
    expect(response?.status()).toBe(403);
    await expect(page.getByRole('alert')).toContainText('This link is for the other team');
  });

  test('an away player joins and votes with the away password', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.awayHref);
    await joinPage.join('AwayPlayer');
    await joinPage.castVote(0, 'Yes');

    await expect(joinPage.voteRadio('Yes')).toBeChecked();
  });

  test('both teams see only the votable dates', async ({ page }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-21T18:30',
    ]);

    // Close the second date: it disappears from every poll, home and away alike.
    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    await editPage.toggleVotable(1);

    // Join as away team — should see only the votable date
    const awayJoinPage = new JoinPage(page);
    await awayJoinPage.goto(session.awayHref);
    await awayJoinPage.join('AwayPlayer');
    // One votable date = exactly one radio trio (Yes / if necessary / No).
    await expect(awayJoinPage.voteForm.getByRole('radio')).toHaveCount(3);

    // Join as home team — the closed date is hidden from them too
    const homeJoinPage = new JoinPage(page);
    await homeJoinPage.goto(session.homeHref);
    await homeJoinPage.join('HomePlayer');
    await expect(homeJoinPage.voteForm.getByRole('radio')).toHaveCount(3);
  });

  // ponytail: EditPage.createSession() navigates to the scrape wizard first, so
  // if page was on the editUrl it will navigate away. Call goto() on editPage
  // before asserting.
  test('vote tally shows only own-team votes', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);

    // Join as home player and vote Yes
    const homeJoinPage = new JoinPage(page);
    await homeJoinPage.goto(session.homeHref);
    await homeJoinPage.join('HomeVoter');
    await homeJoinPage.castVote(0, 'Yes');

    // Join as away player — tally should show 0 away votes
    const awayJoinPage = new JoinPage(page);
    await awayJoinPage.goto(session.awayHref);
    await awayJoinPage.join('AwayVoter');

    let tallyTable = awayJoinPage.voteSummaryTable();
    // The visually-hidden caption keeps the table's accessible name.
    await expect(tallyTable).toBeVisible();
    await expect(
      awayJoinPage.voteSummarySection().getByRole('table', { name: 'Vote summary' }),
    ).toBeVisible();
    await expect(
      tallyTable.getByRole('rowgroup').last().getByRole('row').first().getByRole('cell').nth(1),
    ).toHaveText('0'); // yes = 0 (no away-team votes yet)

    // Cast away team vote
    await awayJoinPage.castVote(0, 'No');

    // Now away team tally should show 1 No (0 Yes, 0 if necessary)
    tallyTable = awayJoinPage.voteSummaryTable();
    await expect(
      tallyTable.getByRole('rowgroup').last().getByRole('row').first().getByRole('cell').nth(1),
    ).toHaveText('0'); // yes
    await expect(
      tallyTable.getByRole('rowgroup').last().getByRole('row').first().getByRole('cell').nth(2),
    ).toHaveText('0'); // if necessary
    await expect(
      tallyTable.getByRole('rowgroup').last().getByRole('row').first().getByRole('cell').nth(3),
    ).toHaveText('1'); // no
  });

  test('join and vote steps name the match and are accessible', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    // The invitation says which match it is about (h1 and tab title), and that
    // it is about postponing it: the original date and the status beneath.
    await expect(joinPage.heading).toHaveText(MATCHUP);
    await expect(page).toHaveTitle(MATCHUP);
    await expect(page.getByText(ORIGINAL_DATE)).toBeVisible();
    await expect(page.getByText('Status: Voting', { exact: true })).toBeVisible();
    // One page title: the h1 is the only heading.
    await expect(page.getByRole('heading')).toHaveCount(1);
    // One left edge: Continue starts where its form's field does.
    const fieldBox = await joinPage.playerNameInput.locator('..').boundingBox();
    const buttonBox = await joinPage.continueButton.boundingBox();
    expect(buttonBox?.x).toBeCloseTo(fieldBox?.x ?? Number.NaN, 0);
    await expect(page).toBeAccessible();
    await waitForIdle(page);
    await expect(page).toHaveScreenshot('join.png', { fullPage: true });

    // The vote step keeps the same head: the match, the original date and the status.
    await joinPage.join('Dora');
    await expect(joinPage.heading).toHaveText(MATCHUP);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page).toHaveTitle(MATCHUP);
    await expect(page.getByText(ORIGINAL_DATE)).toBeVisible();
    await expect(page.getByText('Status: Voting', { exact: true })).toBeVisible();
    await expect(page).toBeAccessible();
  });

  test('shows the pre-proposal empty state to either team when no dates are votable', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // Close the only date; both teams land on the pre-proposal empty state.
    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    await editPage.toggleVotable(0);

    const awayJoinPage = await new JoinPage(page).goto(session.awayHref);
    await awayJoinPage.join('Charlie');

    await expect(awayJoinPage.noDatesMessage).toBeVisible();
    await expect(awayJoinPage.voteSummarySection()).toHaveCount(0);

    const homeJoinPage = await new JoinPage(page).goto(session.homeHref);
    await homeJoinPage.join('Dora');

    await expect(homeJoinPage.noDatesMessage).toBeVisible();
    await expect(homeJoinPage.voteSummarySection()).toHaveCount(0);
  });

  test('full happy path: propose, both teams vote, confirm, confirmed-info view', async ({
    page,
  }) => {
    // Scrape + four joins/votes + two navigations: tripled to survive
    // full-suite parallel contention.
    test.slow();
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // Home team: two players join and vote.
    const homeJoinPage = new JoinPage(page);
    await homeJoinPage.goto(session.homeHref);
    await homeJoinPage.join('Alice');
    await homeJoinPage.castVote(0, 'Yes');

    // Second same-team voter: the first join set localStorage, which auto-redirects
    // the join page; clear the stored identity so Bob reaches the register form.
    await page.evaluate((sid) => {
      localStorage.removeItem(`postpony-player-${sid}-home`);
    }, session.id);
    await homeJoinPage.goto(session.homeHref);
    await homeJoinPage.join('Bob');
    await homeJoinPage.castVote(0, 'Yes');

    // Edit view: per-player votes by name + "N/M voted" count via the inline
    // vote dots. Two of the five home-team players (3 scraped + Alice + Bob)
    // vote, so the single proposed date reads 2/5 voted.
    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    await expect(editPage.voteDotCount(0)).toHaveText('2/5 voted');
    await expect(editPage.ownTeamVotesSummary(0)).toContainText('2 yes, 0 if necessary, 0 no');

    // The proposed date is votable by both teams out of the box; have the
    // opponent vote on it.
    const awayJoinPage = new JoinPage(page);
    await awayJoinPage.goto(session.awayHref);
    await awayJoinPage.join('Charlie');
    await awayJoinPage.castVote(0, 'No');

    // The opponent captain accepts the date before the organizer
    // confirms it.
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);

    // Confirm the date.
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status).toContainText('Confirmed');

    // Both team-facing routes now render the pure-info confirmed view.
    const confirmedPage = new JoinPage(page);
    await confirmedPage.goto(session.homeHref);
    await expect(confirmedPage.confirmedInfo).toBeVisible();
    // The result leads: the confirmed date is the one h1, the match beneath, no chip.
    await expect(confirmedPage.heading).toHaveText(/^Th January 14 8:00\sPM 2027$/);
    await expect(page.getByRole('heading')).toHaveCount(1);
    await expect(page.getByText(MATCHUP, { exact: true })).toBeVisible();
    await expect(page.getByText(/^Originally Th January 14 /)).toBeVisible();
    await expect(page.getByText(/^Status:/)).toHaveCount(0);
    await expect(page).toHaveTitle(MATCHUP);
    // Calendar export is the view's one filled button.
    expect(await filledButtonNames(page)).toEqual([
      expect.stringContaining('Export as calendar (.ics)'),
    ]);
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);

    const awayPlayerId = await confirmedPage.storedPlayerId(session.id, 'away');
    await page.goto(
      `/join/${session.id}/away/vote?playerId=${awayPlayerId}&token=${session.awayToken}`,
    );
    await expect(confirmedPage.confirmedInfo).toBeVisible();
    await expect(confirmedPage.voteForm).toHaveCount(0);
  });

  test('blocks registration after confirm: join link renders the confirmed view, no register form', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);

    // The opponent captain accepts the date before the organizer
    // confirms it.
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);

    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status).toContainText('Confirmed');

    const confirmedPage = new JoinPage(page);
    await confirmedPage.goto(session.awayHref);

    await expect(confirmedPage.confirmedInfo).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
    await expect(page.getByLabel('Or enter your name')).toHaveCount(0);

    await expect(page).toBeAccessible();
  });
});

test.describe('Click-to-vote from the calendar export', () => {
  test('happy path: an IfNecessary link in the personalized .ics casts the vote', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await expect(joinPage.voteHeadingOf('Alice')).toBeVisible();

    const playerId = await joinPage.storedPlayerId(session.id, 'home');

    // The poll's export link is the personalized download.
    const href = (await joinPage.exportCalendarLink.getAttribute('href')) ?? '';
    expect(new URL(href).searchParams.get('playerId')).toBe(playerId);

    // A real browser download so the Content-Disposition filename is exercised.
    const downloadPromise = page.waitForEvent('download');
    await joinPage.exportCalendarLink.click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.ics$/);

    const response = await page.request.get(href);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/calendar');
    const disposition = response.headers()['content-disposition'] ?? '';
    expect(disposition).toMatch(/^attachment; filename=".+\.ics"$/);

    const body = await response.text();
    const link = extractVoteLink(body, 'IfNecessary');
    expect(link).toContain(`token=${session.homeToken}`);
    expect(link).toContain(`playerId=${playerId}`);

    // Clicking the embedded link casts that Participant's vote in one step.
    await page.goto(link);
    await expect(joinPage.voteHeadingOf('Alice')).toBeVisible();
    await expect(page.getByText('Votes saved')).toBeVisible();
    await expect(joinPage.voteRadio('IfNecessary')).toBeChecked();
    await expect(joinPage.voteRadio('Yes')).not.toBeChecked();

    await expect(page).toBeAccessible();
  });

  test('error path: a link without playerId routes through who-are-you and still lands the vote', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    // Fetching the export without a Player identity yields an unpersonalized file.
    const personalizedHref = (await joinPage.exportCalendarLink.getAttribute('href')) ?? '';
    const unpersonalizedUrl = new URL(personalizedHref);
    unpersonalizedUrl.searchParams.delete('playerId');

    const response = await page.request.get(unpersonalizedUrl.toString());
    expect(response.status()).toBe(200);
    const yesLink = extractVoteLink(await response.text(), 'Yes');
    expect(yesLink).not.toContain('playerId=');

    // A browser without a stored identity on this team has to identify first.
    await joinPage.storedPlayerId(session.id, 'home');
    await page.evaluate((sid) => {
      localStorage.removeItem(`postpony-player-${sid}-home`);
    }, session.id);
    await page.goto(yesLink);

    // The pending choice survives: the register step renders, not the poll.
    await expect(joinPage.playerNameInput).toBeVisible();
    await expect(joinPage.voteHeading).toHaveCount(0);

    // After registering, the vote lands without re-selecting the choice.
    await joinPage.join('Bob');
    await expect(joinPage.voteHeadingOf('Bob')).toBeVisible();
    await expect(page.getByText('Votes saved')).toBeVisible();
    await expect(joinPage.voteRadio('Yes')).toBeChecked();
    await expect(joinPage.voteRadio('No')).not.toBeChecked();
  });
});

test.describe('Scriptless vote submission', () => {
  test('happy path: a no-JS participant registers, saves a vote, and it persists', async ({
    newContext,
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-11T20:00']);

    const context = await newContext({ javaScriptEnabled: false });
    const noJsPage = await context.newPage();
    const joinPage = new JoinPage(noJsPage);

    // Registration is a plain form POST, so it works without the runtime.
    await joinPage.goto(session.homeHref);
    await joinPage.identify('Joy');
    await expect(joinPage.voteHeadingOf('Joy')).toBeVisible();

    // The browser opens a chip's popup on its own: the week's Venue chip shows the address.
    const address = noJsPage.getByText('Dennigkofenweg 169');
    await expect(address).toBeHidden();
    await joinPage.voteForm.getByRole('button', { name: /^\(1\) Turnhalle orange/ }).click();
    await expect(address).toBeVisible();
    await noJsPage.keyboard.press('Escape');
    await expect(address).toBeHidden();

    // Toggle the first date's choice by label, then submit the raw form.
    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await joinPage.voteForm.getByRole('button', { name: 'Save votes' }).click();
    await expect(joinPage.savedMessage).toBeInViewport({ ratio: 1 });

    // The choice is stored: still checked after a plain reload.
    await noJsPage.reload();
    await expect(joinPage.voteGroup(0).getByRole('radio', { name: 'Yes' })).toBeChecked();

    await joinPage.switchPlayerLink.click();
    await expect(noJsPage.getByRole('group', { name: 'Select your name' })).toBeVisible();
  });

  test('"Set all: No" saves every listed date and shows it on the returned page', async ({
    newContext,
    page,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-11T20:00',
      '2027-01-14T20:00',
    ]);
    const context = await newContext({ javaScriptEnabled: false });
    const noJsPage = await context.newPage();
    const joinPage = await new JoinPage(noJsPage).goto(session.homeHref);
    await joinPage.identify('Joy');

    await joinPage.setAllControls.getByRole('button', { name: 'Set all: No', exact: true }).click();

    await expect(joinPage.savedMessage).toBeVisible();
    for (const index of [0, 1]) {
      await expect(joinPage.voteGroup(index).getByRole('radio', { name: 'No' })).toBeChecked();
    }
  });

  for (const size of ['phoneSmall', 'phone', 'desktop'] as const) {
    test(`"Save votes" starts at the left edge of the date cards (${size})`, async ({
      newContext,
      page,
    }) => {
      const { session } = await EditPage.createSession(page, ['2027-01-11T20:00']);
      const context = await newContext({
        javaScriptEnabled: false,
        viewport: viewports[size],
      });
      const joinPage = await new JoinPage(await context.newPage()).goto(session.homeHref);
      await joinPage.identify('Joy');

      const saveButton = joinPage.voteForm.getByRole('button', { name: 'Save votes' });
      // The styles may still be loading.
      await expect(async () => {
        expect((await boxOf(saveButton)).x).toBe((await boxOf(joinPage.voteGroup(0))).x);
      }).toPass({ timeout: 5000 });
    });
  }

  test('likely error path: submitting as an unknown player routes back to identify', async ({
    newContext,
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-11T20:00']);

    const context = await newContext({ javaScriptEnabled: false });
    const noJsPage = await context.newPage();
    const joinPage = new JoinPage(noJsPage);
    await joinPage.goto(session.homeHref);
    await joinPage.identify('Joy');

    // A stale vote link (valid session+token, unknown player) must not lose the
    // participant: the server sends the register step instead of an error page.
    const voteUrl = new URL(noJsPage.url());
    voteUrl.searchParams.set('playerId', 'no-such-player');
    await noJsPage.goto(voteUrl.toString());

    await expect(joinPage.playerNameInput).toBeVisible();
    await expect(joinPage.voteHeading).toHaveCount(0);
  });
});

const DATES: [string, ...string[]] = ['2027-01-14T20:00', '2027-01-15T20:00'];

async function openPoll(page: Page, dates = DATES): Promise<JoinPage> {
  const { session } = await EditPage.createSession(page, dates);
  const joinPage = await new JoinPage(page).goto(session.homeHref);
  await joinPage.join('Alice');
  await page.waitForLoadState('load');
  return joinPage;
}

function isSave(request: Request): boolean {
  return request.method() === 'POST';
}

interface HeldAnswers {
  /** Resolves when the server has handled the first save: a later save cannot collide with it. */
  readonly firstStored: Promise<undefined>;
  readonly release: () => void;
}

/** Holds back the answers to the first saves (`count`); the server handles each save at once. */
async function holdFirstAnswers(page: Page, count = 1): Promise<HeldAnswers> {
  const firstStored = Promise.withResolvers<undefined>();
  const released = Promise.withResolvers<undefined>();
  let held = 0;
  await page.route('**/vote?*', async (route) => {
    if (!isSave(route.request()) || held === count) {
      await route.fallback();
      return;
    }
    held += 1;
    const response = await route.fetch();
    firstStored.resolve(undefined);
    await released.promise;
    await route.fulfill({ response });
  });
  return {
    firstStored: firstStored.promise,
    release: (): void => {
      released.resolve(undefined);
    },
  };
}

/**
 * Resolves when a choice has waited out its delay and htmx would send it now. The value
 * says whether htmx does send it.
 */
async function waitForChoiceDue(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        document.addEventListener('htmx:config:request', (event) => {
          if (event.target instanceof Element && event.target.id === 'vote-form')
            resolve(!event.defaultPrevented);
        });
      }),
  );
}

/** Clicks both within the vote form's trigger delay, however busy the machine is. */
async function clickAtOnce(first: Locator, second: Locator): Promise<void> {
  await first.evaluate(
    (element: HTMLElement, next) => {
      element.click();
      (next as HTMLElement).click();
    },
    await second.elementHandle(),
  );
}

/** Resolves when nothing waits in the trigger delay any more after the last choice. */
async function waitForDelayOver(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let delay: ReturnType<typeof setTimeout>;
        // htmx has started its own delay by now, so this one ends right after it.
        document.addEventListener('change', () => {
          clearTimeout(delay);
          delay = setTimeout(resolve, 400);
        });
      }),
  );
}

function option(joinPage: JoinPage, dateIndex: number, name: string): Locator {
  return joinPage.voteGroup(dateIndex).getByRole('radio', { name, exact: true });
}

interface BottomEdgeOption {
  readonly radio: Locator;
  readonly label: Locator;
  readonly day: Locator;
}

/** "Yes" on one date of the German page. */
function yesOf(page: Page, date: RegExp): BottomEdgeOption {
  const group = page.getByRole('group', { name: date });
  return {
    radio: group.getByRole('radio', { name: 'Ja', exact: true }),
    // The whole label, which is the tap area: its text alone is smaller.
    label: group.locator('label').filter({ hasText: /^Ja$/ }),
    day: group.getByText(date),
  };
}

/** Scrolls until the option ends just above the edge of the screen, where the bar shows. */
async function scrollToBottomEdge(label: Locator): Promise<Box> {
  await label.evaluate((element) => {
    window.scrollBy(0, element.getBoundingClientRect().bottom - window.innerHeight + 2);
  });
  return boxOf(label);
}

/** Not `click()`: Playwright would scroll the option clear of the edge first. */
async function tap(page: Page, { x, y, width, height }: Box): Promise<void> {
  await page.mouse.click(x + width / 2, y + height / 2);
}

function setAllButton(joinPage: JoinPage, name: string): Locator {
  return joinPage.setAllControls.getByRole('button', { name, exact: true });
}

async function shownVotes(joinPage: JoinPage): Promise<boolean[]> {
  return joinPage.voteForm
    .getByRole('radio')
    .evaluateAll((radios) => radios.map((radio) => radio.matches(':checked')));
}

async function expectScreenShowsWhatIsSaved(page: Page, joinPage: JoinPage): Promise<void> {
  await expect(joinPage.savedMessage).toBeVisible();
  const shown = await shownVotes(joinPage);
  await page.reload();
  expect(shown).toEqual(await shownVotes(joinPage));
}

test.describe('"Set all" beside the single choices', () => {
  test('Enter on a vote option changes no other date', async ({ page }) => {
    const joinPage = await openPoll(page);
    await joinPage.castVote(0, 'IfNecessary');
    await joinPage.castVote(1, 'No');

    await joinPage.voteGroup(0).getByRole('radio', { name: 'If necessary' }).focus();
    const saved = joinPage.waitForVoteSave();
    await page.keyboard.press('Enter');
    await saved;

    await expect(joinPage.voteGroup(0).getByRole('radio', { name: 'If necessary' })).toBeChecked();
    await expect(joinPage.voteGroup(1).getByRole('radio', { name: 'No' })).toBeChecked();
  });

  test('"Set all" keeps focus and the scroll position', async ({ page }) => {
    await setViewport(page, 'phone', { height: 500 });
    const joinPage = await openPoll(page);
    const noButton = setAllButton(joinPage, 'Set all: No');
    // The bar is pinned: the dates scroll under it.
    await page.evaluate(() => {
      window.scrollTo(0, 450);
    });
    await noButton.focus();
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(0);

    const saved = joinPage.waitForVoteSave();
    await page.keyboard.press('Enter');
    await saved;

    await expect(joinPage.savedMessage).toBeAttached();
    await expect(noButton).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });

  // `force` clicks where a user would: also on a control that is locked for the moment.
  test('a choice made while "Set all" is saving: the screen shows what is saved', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    await joinPage.castVote(0, 'Yes');
    await joinPage.castVote(1, 'IfNecessary');
    const answers = await holdFirstAnswers(page);

    await setAllButton(joinPage, 'Set all: No').click();
    await answers.firstStored;
    await expect(option(joinPage, 0, 'If necessary')).toBeDisabled();
    await joinPage.voteGroup(0).getByText('If necessary', { exact: true }).click({ force: true });
    await expect(option(joinPage, 0, 'Yes')).toBeChecked();
    answers.release();

    for (const index of [0, 1]) {
      await expect(option(joinPage, index, 'No')).toBeChecked();
    }
    await expectScreenShowsWhatIsSaved(page, joinPage);
    for (const index of [0, 1]) {
      await expect(option(joinPage, index, 'No')).toBeChecked();
    }
  });

  test('"Set all" chosen while a choice is saving: the screen shows what is saved', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await answers.firstStored;
    const setAllSent = page.waitForRequest(isSave);
    await setAllButton(joinPage, 'Set all: No').click({ force: true });
    await setAllSent;
    answers.release();

    await expectScreenShowsWhatIsSaved(page, joinPage);
    for (const index of [0, 1]) {
      await expect(joinPage.voteGroup(index).getByRole('radio', { name: 'No' })).toBeChecked();
    }
  });

  test('a second "Set all" while the first is saving wins', async ({ page }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);

    await setAllButton(joinPage, 'Set all: Yes').click();
    await answers.firstStored;
    const secondSent = page.waitForRequest(isSave);
    await setAllButton(joinPage, 'Set all: No').click();
    await secondSent;
    answers.release();

    await expectScreenShowsWhatIsSaved(page, joinPage);
    for (const index of [0, 1]) {
      await expect(joinPage.voteGroup(index).getByRole('radio', { name: 'No' })).toBeChecked();
    }
  });

  test('a choice overruled by a "Set all" that fails stays unsaved until it is picked again', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    const choiceSent = waitForChoiceDue(page);
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    const yes = joinPage.voteGroup(0).getByText('Yes', { exact: true });

    await clickAtOnce(yes, setAllButton(joinPage, 'Set all: No'));

    expect(await choiceSent).toBe(false);
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(option(joinPage, 0, 'Yes')).toBeChecked();
    await expect(option(joinPage, 0, 'Yes')).toBeEnabled();

    await yes.click();

    await expect(page.getByRole('alert')).toHaveCount(0);
    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(option(joinPage, 0, 'Yes')).toBeChecked();
  });

  // The choice still waits out its 400 ms when "Set all" is sent. A save that reaches the
  // server late is handled after the choice, a late answer arrives after the choice's.
  for (const slow of ['request', 'answer'] as const) {
    test(`"Set all" right after a choice wins, on a slow ${slow}`, async ({ page }) => {
      const joinPage = await openPoll(page);
      const choiceDue = waitForChoiceDue(page);
      await page.route('**/vote?*', async (route) => {
        if (!route.request().postData()?.includes('setAll')) {
          await route.fallback();
          return;
        }
        if (slow === 'request') await choiceDue;
        const response = await route.fetch();
        if (slow === 'answer') await choiceDue;
        await route.fulfill({ response });
      });

      const setAllAnswered = page.waitForResponse(
        (response) => response.request().postData()?.includes('setAll') === true,
      );
      await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
      await setAllButton(joinPage, 'Set all: No').click();
      await setAllAnswered;

      await expectScreenShowsWhatIsSaved(page, joinPage);
      for (const index of [0, 1]) {
        await expect(joinPage.voteGroup(index).getByRole('radio', { name: 'No' })).toBeChecked();
      }
    });
  }
});

test.describe('Saving single choices', () => {
  test('a choice made while a save is running replaces it: saved and shown', async ({ page }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page, 2);

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await answers.firstStored;
    // The second save leaves while the first is still unanswered: it does not queue behind it.
    const second = page.waitForRequest(isSave);
    await joinPage.voteGroup(0).getByText('No', { exact: true }).click();
    await second;
    await expect(joinPage.savingIndicator).toBeVisible();
    // The replaced save has ended by now; that is no failure.
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(joinPage.savedMessage).toBeHidden();
    answers.release();

    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(joinPage.savingIndicator).toBeHidden();
    await expect(option(joinPage, 0, 'No')).toBeChecked();
  });

  test('a choice still waiting when the running save is answered is saved and shown', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await answers.firstStored;
    const second = page.waitForRequest(isSave);
    await joinPage.voteGroup(1).getByText('No', { exact: true }).click();
    answers.release();
    await second;

    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(option(joinPage, 0, 'Yes')).toBeChecked();
    await expect(option(joinPage, 1, 'No')).toBeChecked();
  });

  test('arrow keys save once, when the Participant settles', async ({ page }) => {
    const joinPage = await openPoll(page);
    await joinPage.castVote(0, 'Yes');
    let saves = 0;
    page.on('request', (request) => {
      if (isSave(request)) saves += 1;
    });

    await option(joinPage, 0, 'Yes').focus();
    const saved = joinPage.waitForVoteSave();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await saved;

    await expect(option(joinPage, 0, 'No')).toBeFocused();
    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(option(joinPage, 0, 'No')).toBeChecked();
    expect(saves).toBe(1);
  });

  test('a failed choice picked again by way of another option is saved once', async ({ page }) => {
    const joinPage = await openPoll(page);
    const group = joinPage.voteGroup(0);
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    await group.getByText('No', { exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    const answers = await holdFirstAnswers(page, 2);
    let saves = 0;
    page.on('request', (request) => {
      if (isSave(request)) saves += 1;
    });
    const delayOver = waitForDelayOver(page);

    await clickAtOnce(
      group.getByText('Yes', { exact: true }),
      group.getByText('No', { exact: true }),
    );
    await delayOver;
    answers.release();

    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(option(joinPage, 0, 'No')).toBeChecked();
    expect(saves).toBe(1);
  });

  test('Enter right after an arrow key saves, ends the spinner and keeps focus', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    await joinPage.castVote(0, 'Yes');

    await option(joinPage, 0, 'Yes').focus();
    const saved = joinPage.waitForVoteSave();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await saved;

    await expect(option(joinPage, 0, 'If necessary')).toBeFocused();
    await expect(joinPage.savingIndicator).toBeHidden();
    await expectScreenShowsWhatIsSaved(page, joinPage);
    await expect(option(joinPage, 0, 'If necessary')).toBeChecked();
  });

  test('Enter on an option keeps focus on it', async ({ page }) => {
    const joinPage = await openPoll(page);
    await joinPage.castVote(1, 'No');

    await option(joinPage, 1, 'No').focus();
    const saved = joinPage.waitForVoteSave();
    await page.keyboard.press('Enter');
    await saved;

    await expect(option(joinPage, 1, 'No')).toBeFocused();
  });

  const NEXT_CONTROLS: readonly {
    readonly name: string;
    readonly control: (joinPage: JoinPage) => Locator;
  }[] = [
    { name: '"Set all"', control: (joinPage) => setAllButton(joinPage, 'Set all: No') },
    { name: 'the calendar export', control: (joinPage) => joinPage.exportCalendarLink },
  ];
  for (const { name, control } of NEXT_CONTROLS) {
    test(`moving on to ${name} while a choice is saved keeps focus there`, async ({ page }) => {
      const joinPage = await openPoll(page);
      const answers = await holdFirstAnswers(page);

      await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
      await control(joinPage).focus();
      await answers.firstStored;
      const saved = joinPage.waitForVoteSave();
      answers.release();
      await saved;

      await expect(joinPage.savedMessage).toBeVisible();
      await expect(control(joinPage)).toBeFocused();
    });
  }

  test('a tooltip dismissed with Escape stays dismissed on the option across its save', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);
    const tooltip = joinPage.voteGroup(0).getByRole('tooltip', { name: 'Yes, I have time' });

    await option(joinPage, 0, 'Yes').focus();
    await page.keyboard.press('Space');
    await answers.firstStored;
    await expect(tooltip).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await expect(tooltip).toBeHidden();
    const saved = joinPage.waitForVoteSave();
    answers.release();
    await saved;

    await expect(option(joinPage, 0, 'Yes')).toBeFocused();
    // The refocused tooltip would start its fade-in a frame later.
    await page.evaluate(async () => {
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await expect(tooltip).toBeHidden();
  });
});

// Ticket 35: each vote option's tooltip opens next to its own option, stays on
// screen, and leaves its date (the card's legend) readable.
const TOOLTIP_TEXTS = {
  'de-CH': {
    date: 'Do 14. Januar 20:00 2027',
    next: 'Fr 15. Januar 20:00 2027',
    setAll: 'Alle Termine umstellen',
    all: 'Alle',
    name: 'Oder gib deinen Namen ein',
    go: 'Weiter',
    options: [
      ['Ja', 'Ja, ich habe Zeit'],
      ['Notfalls', 'Falls sonst niemand kann'],
      ['Nein', 'Ich habe keine Zeit'],
    ],
  },
  'en-US': {
    date: 'Th January 14 8:00 PM 2027',
    next: 'Fr January 15 8:00 PM 2027',
    setAll: 'Set all',
    all: 'Set all',
    name: 'Or enter your name',
    go: 'Continue',
    options: [
      ['Yes', 'Yes, I have time'],
      ['If necessary', "I'll make it work if needed"],
      ['No', "I don't have time"],
    ],
  },
} as const;

test.describe('Vote tooltips sit by their option', () => {
  const cases = [
    { viewport: 'phoneSmall', locale: 'de-CH' },
    { viewport: 'phoneSmall', locale: 'en-US' },
    { viewport: 'desktop', locale: 'de-CH' },
  ] as const;

  for (const c of cases) {
    test(`${c.viewport}, ${c.locale}: a focused option's tooltip opens by it, on screen, clear of its date`, async ({
      page,
    }) => {
      const text = TOOLTIP_TEXTS[c.locale];
      const { width } = viewports[c.viewport];
      await setViewport(page, c.viewport);
      const { session } = await EditPage.createSession(page, [
        '2027-01-14T20:00',
        '2027-01-15T20:00',
      ]);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.switchLanguage(c.locale);
      await page.getByLabel(text.name).fill('Dora');
      await page.getByRole('button', { name: text.go }).click();
      const card = page.getByRole('group', { name: text.date });
      const date = card.getByText(text.date, { exact: true });
      await expect(date).toBeVisible();
      // The web font moves the dates when it arrives: measure after it.
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const nextBox = await page
        .getByRole('group', { name: text.next })
        .getByText(text.next, { exact: true })
        .boundingBox();
      const setAll = page.getByRole('group', { name: text.setAll, exact: true });
      const setAllBox = await setAll.getByText(text.setAll, { exact: true }).boundingBox();
      if (!nextBox || !setAllBox) {
        throw new Error('no box for the next date or the Set-all label');
      }

      for (const [option, tipText] of text.options) {
        const radio = card.getByRole('radio', { name: option, exact: true });
        // Keyboard and screen-reader users get the tooltip text too.
        await expect(radio).toHaveAccessibleDescription(tipText);
        await radio.focus();
        const tooltip = card.getByRole('tooltip', { name: tipText });
        await expect(tooltip).toHaveCSS('opacity', '1');
        const tip = await tooltip.boundingBox();
        const label = await card.getByText(option, { exact: true }).boundingBox();
        const dateBox = await date.boundingBox();
        if (!tip || !label || !dateBox) {
          throw new Error(`no box for ${option}`);
        }
        expect(tip.x, `${option} tooltip starts on screen`).toBeGreaterThanOrEqual(0);
        expect(tip.x + tip.width, `${option} tooltip ends on screen`).toBeLessThanOrEqual(width);
        expect(
          tip.x < label.x + label.width && label.x < tip.x + tip.width,
          `${option} tooltip opens by its option`,
        ).toBe(true);
        expect(overlaps(tip, dateBox), `${option} tooltip covers its date`).toBe(false);
        expect(overlaps(tip, label), `${option} tooltip covers its option`).toBe(false);
        expect(overlaps(tip, nextBox), `${option} tooltip covers the next date`).toBe(false);

        // The Set-all button's tooltip: on screen and clear of its label.
        const button = setAll.getByRole('button', { name: `${text.all}: ${option}`, exact: true });
        await expect(button).toHaveAccessibleDescription(tipText);
        await button.focus();
        const allTooltip = setAll.getByRole('tooltip', { name: tipText });
        await expect(allTooltip).toHaveCSS('opacity', '1');
        const allTip = await allTooltip.boundingBox();
        if (!allTip) {
          throw new Error(`no box for set-all ${option}`);
        }
        expect(allTip.x, `set-all ${option} tooltip starts on screen`).toBeGreaterThanOrEqual(0);
        expect(
          allTip.x + allTip.width,
          `set-all ${option} tooltip ends on screen`,
        ).toBeLessThanOrEqual(width);
        expect(overlaps(allTip, setAllBox), `set-all ${option} tooltip covers its label`).toBe(
          false,
        );
      }
      await expect(page).toBeAccessible();
    });
  }
});

test.describe('Vote tooltips at the edges of the screen', () => {
  for (const viewport of ['phoneSmall', 'phone', 'tablet'] as const) {
    test(`${viewport}, text size doubled: every tooltip is fully on screen`, async ({ page }) => {
      await setViewport(page, viewport);
      const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.join('Alice');

      for (const locale of ['en-US', 'de-CH'] as const) {
        const text = TOOLTIP_TEXTS[locale];
        await joinPage.switchLanguage(locale);
        await enlargeText(page);
        await waitForIdle(page);
        const card = page.getByRole('group', { name: text.date });
        const setAll = page.getByRole('group', { name: text.setAll, exact: true });
        for (const [option, tipText] of text.options) {
          for (const [group, control] of [
            [card, card.getByRole('radio', { name: option, exact: true })],
            [setAll, setAll.getByRole('button', { name: `${text.all}: ${option}`, exact: true })],
          ] as const) {
            await control.focus();
            const tooltip = group.getByRole('tooltip', { name: tipText });
            await expect(tooltip).toHaveCSS('opacity', '1');
            const { x, width } = await boxOf(tooltip);
            const name = `${locale}, ${group === card ? 'date' : 'Set all'}, ${option}`;
            expect.soft(x, `${name}: starts on screen`).toBeGreaterThanOrEqual(0);
            expect
              .soft(x + width, `${name}: ends on screen`)
              .toBeLessThanOrEqual(viewports[viewport].width);
          }
        }
      }
    });
  }

  for (const viewport of ['phoneSmall', 'phone', 'desktop'] as const) {
    test(`${viewport}: the tooltip of "No" is by its option, and only the option opens it`, async ({
      page,
    }) => {
      await setViewport(page, viewport);
      const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.join('Alice');
      await waitForIdle(page);

      for (const [group, control] of [
        [joinPage.voteGroup(0), joinPage.voteGroup(0).getByText('No', { exact: true })],
        [
          joinPage.setAllControls,
          joinPage.setAllControls.getByRole('button', { name: 'Set all: No', exact: true }),
        ],
      ] as const) {
        const tooltip = group.getByRole('tooltip', { name: "I don't have time" });
        await control.hover();
        await expect(tooltip).toHaveCSS('opacity', '1');
        const tip = await boxOf(tooltip);
        const option = await boxOf(control);
        expect(tip.x).toBeLessThan(option.x + option.width);
        expect(tip.x + tip.width).toBeGreaterThan(option.x);

        await page.mouse.move(option.x + option.width + 8, option.y + option.height / 2);
        await expect(tooltip).toBeHidden();
      }
    });
  }
});

// Ticket 39: Escape dismisses a visible tooltip without moving focus (WCAG 1.4.13).
test.describe('Escape hides a vote tooltip', () => {
  for (const viewport of ['phone', 'desktop'] as const) {
    test(`${viewport}: Escape hides a date card's and the Set-all bar's tooltip, focus stays, coming back shows it`, async ({
      page,
    }) => {
      await setViewport(page, viewport);
      const { session } = await EditPage.createSession(page, [
        '2027-01-14T20:00',
        '2027-01-15T20:00',
      ]);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.join('Alice');

      const card = joinPage.voteGroup(0);
      const setAll = page.getByRole('group', { name: 'Set all', exact: true });
      const controls = [
        {
          control: card.getByRole('radio', { name: 'If necessary', exact: true }),
          tooltip: card.getByRole('tooltip', { name: "I'll make it work if needed" }),
        },
        {
          control: setAll.getByRole('button', { name: 'Set all: No', exact: true }),
          tooltip: setAll.getByRole('tooltip', { name: "I don't have time" }),
        },
      ];
      for (const { control, tooltip } of controls) {
        await control.focus();
        await expect(tooltip).toHaveCSS('opacity', '1');

        await page.keyboard.press('Escape');
        await expect(tooltip).toBeHidden();
        await expect(control).toBeFocused();

        await joinPage.voteGroup(1).getByRole('radio', { name: 'Yes', exact: true }).focus();
        await control.focus();
        await expect(tooltip).toHaveCSS('opacity', '1');
      }

      // Saving re-renders the vote form and refocuses the button: still dismissed.
      const setAllNo = controls[1];
      if (!setAllNo) {
        throw new Error('no Set-all control');
      }
      await page.keyboard.press('Escape');
      const saved = joinPage.waitForVoteSave();
      await page.keyboard.press('Enter');
      await saved;
      await expect(setAllNo.control).toBeFocused();
      // The refocused tooltip starts its fade-in a frame later: let two frames
      // pass, or toBeHidden passes on the pre-transition style.
      await page.evaluate(async () => {
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      });
      await expect(setAllNo.tooltip).toBeHidden();
      await expect(page).toBeAccessible();
    });
  }
});

test.describe('Where "Votes saved" shows', () => {
  const MANY_DATES: [string, ...string[]] = [
    '2027-01-11T20:00',
    '2027-01-12T20:00',
    '2027-01-13T20:00',
    '2027-01-14T20:00',
    '2027-01-15T20:00',
    '2027-01-16T20:00',
    '2027-01-17T20:00',
    '2027-01-18T20:00',
  ];

  for (const viewport of ['phone', 'desktop'] as const) {
    test(`the first save moves no vote option (${viewport})`, async ({ page }) => {
      await setViewport(page, viewport);
      const joinPage = await openPoll(page);
      const before = await joinPage.voteGroup(1).boundingBox();

      await joinPage.castVote(0, 'Yes');

      await expect(joinPage.savedMessage).toBeInViewport({ ratio: 1 });
      expect(await joinPage.voteGroup(1).boundingBox()).toEqual(before);
    });
  }

  test('every save is announced: the page keeps its status and fills it anew', async ({ page }) => {
    const joinPage = await openPoll(page);
    const announced = await page
      .getByRole('status')
      .filter({ hasNotText: 'Loading' })
      .evaluateHandle((status) => {
        const texts: string[] = [];
        new MutationObserver(() => texts.push(status.textContent)).observe(status, {
          childList: true,
          subtree: true,
        });
        return texts;
      });

    await joinPage.castVote(0, 'Yes');
    await joinPage.castVote(1, 'No');
    await joinPage.setAllVotes('IfNecessary');

    await expect(joinPage.savedMessage).toBeVisible();
    expect((await announced.jsonValue()).join('|')).toBe('Votes saved||Votes saved||Votes saved');
  });

  /** Votes on the last date in German at 320 px, where the bar appears over that option. */
  async function voteAtBottomEdge(page: Page): Promise<{
    readonly yes: BottomEdgeOption;
    readonly message: Locator;
    readonly before: Box;
  }> {
    await setViewport(page, 'phoneSmall', { height: 640 });
    const joinPage = await openPoll(page, MANY_DATES);
    await joinPage.switchLanguage('de-CH');
    await page.waitForLoadState('load');
    const yes = yesOf(page, /^Mo 18\. Januar/);
    const before = await scrollToBottomEdge(yes.label);

    const saved = joinPage.waitForVoteSave();
    await tap(page, before);
    await saved;
    return { yes, message: page.getByText('Stimmen gespeichert'), before };
  }

  test('a Vote at the bottom edge: message in view, option and day not covered', async ({
    page,
  }) => {
    const { yes, message, before } = await voteAtBottomEdge(page);

    await expect(message).toBeInViewport({ ratio: 1 });
    await expect(yes.radio).toBeFocused();
    expect(await yes.label.boundingBox()).toEqual(before);
    await expectNoOverlap(message, yes.label);
    await expectNoOverlap(message, yes.day);
  });

  test('an option at the bottom edge reached with the keyboard is not covered', async ({
    page,
  }) => {
    const { yes, message } = await voteAtBottomEdge(page);

    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');

    await expect(yes.radio).toBeFocused();
    await expectNoOverlap(message, yes.label);
    await expectNoOverlap(message, yes.day);
  });

  test('the end of the page can be scrolled clear of the message', async ({ page }) => {
    const { message } = await voteAtBottomEdge(page);

    await page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });

    await expectNoOverlap(message, page.getByRole('link', { name: /^Nicht du\?/ }));
    await expect(page).toBeAccessible();
  });
});

test.describe('While a Vote saves slowly', () => {
  for (const viewport of ['phoneSmall', 'phone', 'desktop'] as const) {
    test(`${viewport}, German: a small indicator moves nothing and is clear of the option in use`, async ({
      page,
    }) => {
      await setViewport(page, viewport, { height: 640 });
      const joinPage = await openPoll(page);
      await joinPage.switchLanguage('de-CH');
      await page.waitForLoadState('load');
      const { radio, label, day } = yesOf(page, /^Fr 15\. Januar/);
      const before = await scrollToBottomEdge(label);
      const answers = await holdFirstAnswers(page);

      await tap(page, before);
      await answers.firstStored;

      await expect(joinPage.savingIndicator).toBeInViewport({ ratio: 1 });
      await expect(joinPage.spinner).toBeHidden();
      await expect(radio).toBeFocused();
      expect(await label.boundingBox()).toEqual(before);
      await expectNoOverlap(joinPage.savingIndicator, label);
      await expectNoOverlap(joinPage.savingIndicator, day);
      // Both phones are one page state, the phone layout.
      if (viewport !== 'phone') await expect(page).toBeAccessible();

      answers.release();
      await expect(page.getByText('Stimmen gespeichert')).toBeInViewport({ ratio: 1 });
      await expect(joinPage.savingIndicator).toBeHidden();
      expect(await label.boundingBox()).toEqual(before);
    });
  }

  test('"Set all" shows the small indicator too, and it stands still with reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);

    await setAllButton(joinPage, 'Set all: No').click();
    await answers.firstStored;

    await expect(joinPage.savingIndicator).toBeVisible();
    await expect(joinPage.spinner).toBeHidden();
    const moving = await joinPage.savingIndicator.evaluate(
      (element) => element.getAnimations({ subtree: true }).length,
    );
    expect(moving).toBe(0);
    answers.release();
    await expect(joinPage.savedMessage).toBeVisible();
    await expect(joinPage.savingIndicator).toBeHidden();
  });

  test('the indicator does not blink when an older save ends while a newer choice waits', async ({
    page,
  }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);
    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await answers.firstStored;
    await expect(joinPage.savingIndicator).toBeVisible();
    // Looks at every frame until the newer choice is sent.
    const alwaysVisible = joinPage.savingIndicator.evaluate(
      (element) =>
        new Promise<boolean>((resolve) => {
          let visible = true;
          let sent = false;
          document.addEventListener('htmx:before:request', () => {
            sent = true;
          });
          const look = (): void => {
            visible &&= element.checkVisibility({ visibilityProperty: true });
            if (sent) resolve(visible);
            else requestAnimationFrame(look);
          };
          look();
        }),
    );

    const firstAnswered = page.waitForResponse((response) => isSave(response.request()));
    await joinPage.voteGroup(1).getByText('No', { exact: true }).click();
    answers.release();
    await firstAnswered;

    expect(await alwaysVisible).toBe(true);
    await expect(joinPage.savedMessage).toBeVisible();
    await expect(joinPage.savingIndicator).toBeHidden();
  });

  test('the indicator goes away when the save is refused', async ({ page }) => {
    const joinPage = await openPoll(page);
    const refuse = Promise.withResolvers<undefined>();
    await page.route('**/vote?*', async (route) => {
      await refuse.promise;
      await route.fulfill({ status: 409, body: '' });
    });

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await expect(joinPage.savingIndicator).toBeVisible();
    refuse.resolve(undefined);

    await expect(joinPage.savingIndicator).toBeHidden();
    await expect(joinPage.spinner).toBeHidden();
  });

  test('the indicator waits 300 ms, so it does not flash on a fast save', async ({ page }) => {
    const joinPage = await openPoll(page);
    // Stops the delay when it starts and moves it by hand: no real time decides.
    const visibleAt = joinPage.savingIndicator.evaluate(
      (element) =>
        new Promise<boolean[]>((resolve) => {
          document.addEventListener('htmx:before:request', () => {
            const [delay] = element.parentElement?.getAnimations() ?? [];
            resolve(
              [299, 301].map((time) => {
                delay?.pause();
                if (delay) delay.currentTime = time;
                return element.checkVisibility({ visibilityProperty: true });
              }),
            );
            delay?.play();
          });
        }),
    );

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();

    expect(await visibleAt).toEqual([false, true]);
    await expect(joinPage.savedMessage).toBeVisible();
  });

  test('a link followed meanwhile shows the page spinner', async ({ page }) => {
    const joinPage = await openPoll(page);
    const answers = await holdFirstAnswers(page);
    const pageReleased = Promise.withResolvers<undefined>();
    await page.route(/:\d+\/$/, async (route) => {
      await pageReleased.promise;
      await route.fallback();
    });

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await answers.firstStored;
    await expect(joinPage.spinner).toBeHidden();
    await page.getByRole('banner').getByRole('link').click();

    await expect(joinPage.spinner).toBeVisible();
    // The end of the save does not end the spinner of the link.
    answers.release();
    await expect(joinPage.savingIndicator).toBeHidden();
    await expect(joinPage.spinner).toBeVisible();
    pageReleased.resolve(undefined);
    await expect(joinPage.voteForm).toBeHidden();
    await expect(joinPage.spinner).toBeHidden();
  });
});
