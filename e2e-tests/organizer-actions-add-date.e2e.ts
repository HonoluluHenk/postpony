import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage } from './pages';
import { setViewport } from './viewports';

test.describe('Organizer actions', () => {
  test('organizer can reach Add Proposed Date, the Generator, and sharing links from a long phone edit page', async ({page}) => {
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
    const generatorSummary = page.getByText('Generate Proposed Dates', {exact: true}).last();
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
    expect(await generatorSummary.evaluate((summary) => {
      const disclosure = summary.closest('details');
      return disclosure instanceof HTMLDetailsElement && !disclosure.open;
    }))
      .toBe(true);

    const dialog = page.getByRole('dialog', {name: 'Organizer actions'});
    const addDateLink = dialog.getByRole('link', {name: 'Add Proposed Date', exact: true});
    const generatorLink = dialog.getByRole('link', {name: 'Generate Proposed Dates', exact: true});
    const sharingLinksLink = dialog.getByRole('link', {name: 'Sharing links', exact: true});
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
      .toHaveCount(3);
    await page.keyboard.press('Tab');
    await expect(generatorLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeHidden();
    await expect(generatorSummary)
      .toBeFocused();
    expect(await generatorSummary.evaluate((summary) => {
      const disclosure = summary.closest('details');
      return disclosure instanceof HTMLDetailsElement && disclosure.open;
    }))
      .toBe(true);
    await expect(page.getByRole('button', {name: 'Generate', exact: true}))
      .toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await expect(page)
      .toBeAccessible();

    await actionsButton.focus();
    await page.keyboard.press('Enter');
    await expect(addDateLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(generatorLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(sharingLinksLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeHidden();

    const sharingLinksHeading = page.getByRole('heading', {
      name: 'Invite participants using these links:',
      exact: true,
      level: 3,
    });
    const ownTeamParticipantLink = page.getByRole('link', {name: /^My team invitation link/});
    const opponentCaptainLink = page.getByRole('link', {name: /^Opponent captain link/});
    await expect(sharingLinksHeading)
      .toBeFocused();
    await expect(ownTeamParticipantLink)
      .toBeVisible();
    await expect(opponentCaptainLink)
      .toBeVisible();
    await expect(ownTeamParticipantLink)
      .toHaveAccessibleName(/^My team invitation link/);
    await expect(opponentCaptainLink)
      .toHaveAccessibleName(/^Opponent captain link/);
    await expect(page.getByRole('link', {name: /^(My team invitation link|Opponent captain link)/}))
      .toHaveCount(2);
    await expect(page.getByRole('link', {name: /^Opponent team invitation link/}))
      .toHaveCount(0);
    await expect(ownTeamParticipantLink)
      .toHaveAttribute('href', session.homeHref);
    await expect(opponentCaptainLink)
      .toHaveAttribute('href', session.opponentCaptainHref);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await expect(page)
      .toBeAccessible();

    await page.keyboard.press('Tab');
    await expect(ownTeamParticipantLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    const joinPage = new JoinPage(page);
    await expect(page)
      .toHaveURL(session.homeHref);
    await expect(joinPage.heading)
      .toBeVisible();

    await page.goBack();
    await expect(page)
      .toHaveURL(session.editUrl);
    await actionsButton.focus();
    await page.keyboard.press('Enter');
    await expect(addDateLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(sharingLinksLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog)
      .toBeHidden();
    await expect(sharingLinksHeading)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(ownTeamParticipantLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', {name: 'Copy to clipboard', exact: true}).first())
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(opponentCaptainLink)
      .toBeFocused();
    await page.keyboard.press('Enter');
    const opponentPage = new OpponentPage(page);
    await expect(page)
      .toHaveURL(session.opponentCaptainHref);
    await expect(opponentPage.heading)
      .toBeVisible();
    await expect(opponentPage.teamInviteLink)
      .toBeVisible();
    await page.goBack();
    await expect(page)
      .toHaveURL(session.editUrl);

    await editPage.toggleVotable(0);
    await expect(editPage.votableCheckbox(0))
      .not
      .toBeChecked();
    await expect(editPage.clipboardStatus)
      .toHaveText('Voting disabled');
    await expect(editPage.proposedDateRows)
      .toHaveCount(20);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await actionsButton.click();
    await expect(dialog)
      .toBeVisible();
    await expect(generatorLink)
      .toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog)
      .toBeHidden();
    await expect(page)
      .toBeAccessible();

    await actionsButton.focus();
    await page.keyboard.press('Enter');
    await expect(addDateLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(generatorLink)
      .toBeFocused();
    await page.keyboard.press('Tab');
    await expect(sharingLinksLink)
      .toBeFocused();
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
    await expect(actionsButton)
      .toBeVisible();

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
    await expect(page.getByRole('dialog', {name: 'Aktionen für den Organisator'}).getByRole('link', {
      name: 'Termine vorschlagen (Generator)',
      exact: true,
    }))
      .toBeVisible();
    await expect(page.getByRole('dialog', {name: 'Aktionen für den Organisator'}).getByRole('link', {
      name: 'Links zum Teilen',
      exact: true,
    }))
      .toBeVisible();

    const frenchUrl = new URL(session.editUrl);
    frenchUrl.searchParams.set('lang', 'fr-CH');
    await editPage.goto(frenchUrl.toString());
    const frenchActionsButton = page.getByRole('button', {name: 'Organizer actions', exact: true});
    await expect(frenchActionsButton)
      .toBeVisible();
    await frenchActionsButton.click();
    await expect(page.getByRole('dialog', {name: 'Organizer actions'}).getByRole('link', {
      name: 'Generate Proposed Dates',
      exact: true,
    }))
      .toBeVisible();
    await expect(page.getByRole('dialog', {name: 'Organizer actions'}).getByRole('link', {
      name: 'Sharing links',
      exact: true,
    }))
      .toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page)
      .toBeAccessible();
  });
});
