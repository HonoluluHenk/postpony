import type { Page } from '@playwright/test';
import type { HtmxConfig } from 'htmx.org';
import { boxOf, expectNoOverlap } from './box-of';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage, ScrapePage, StartPage } from './pages';
import { setViewport } from './viewports';
import { waitForIdle } from './wait-for-idle';

/** Holds back every response for `glob` until the returned function is called. */
async function holdBack(page: Page, glob: string): Promise<() => void> {
  const released = Promise.withResolvers<undefined>();
  await page.route(glob, async (route) => {
    await released.promise;
    await route.fallback();
  });
  return () => {
    released.resolve(undefined);
  };
}

/**
 * Every page from now on is usable, but its load event waits until the returned function
 * is called. For an image outside the page, because the logo loads lazily.
 */
async function holdBackLoadEvent(page: Page): Promise<() => void> {
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      new Image().src = '/assets/logos/icon.svg?held-back';
    });
  });
  return holdBack(page, '**/icon.svg?held-back');
}

async function expectStillLoading(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.readyState)).toBe('interactive');
}

const NOT_SAVED = 'Your change was not saved. Check your connection and try again.';
const NOT_LOADED = 'The page could not be loaded. Check your connection and try again.';

/** Opens a poll with one date for Alice; "Yes" is saved and "Votes saved" shows. */
async function openPollWithSavedYes(page: Page): Promise<JoinPage> {
  const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
  const joinPage = await new JoinPage(page).goto(session.homeHref);
  await joinPage.join('Alice');
  await joinPage.castVote(0, 'Yes');
  await expect(joinPage.savedMessage).toBeVisible();
  return joinPage;
}

/** Shortens htmx's 60 seconds without an answer; no test waits that long. */
async function setHtmxTimeout(page: Page, milliseconds: number): Promise<void> {
  await page.evaluate((timeout) => {
    const { htmx } = window as unknown as { htmx: { config: HtmxConfig } };
    htmx.config.defaultTimeout = timeout;
  }, milliseconds);
}

test.describe('Acting faster than the page', () => {
  test('a Vote is saved when the Player leaves right after choosing', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.waitForLoadState('load');
    const voteUrl = page.url();

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await page.goto('/');

    // The Vote is sent while the page goes away, so it may arrive after the next page.
    await expect(async () => {
      await page.goto(voteUrl);
      await expect(joinPage.voteRadio('Yes')).toBeChecked({ timeout: 500 });
    }).toPass();
  });

  test('a Vote is saved once when the Player follows a link inside the app right after choosing', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.waitForLoadState('load');
    const voteUrl = page.url();
    const startPage = new StartPage(page);
    const saves: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'POST') saves.push(request.url());
    });

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await startPage.logoLink.click();
    await expect(startPage.scrapeLink).toBeVisible();

    // The Vote is sent while the page content goes away, so it may arrive after the next page.
    await expect(async () => {
      await page.goto(voteUrl);
      await expect(joinPage.voteRadio('Yes')).toBeChecked({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    expect(saves).toHaveLength(1);
  });

  test('going back to the saved Vote and leaving at once overrules the choice still being saved', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await joinPage.castVote(0, 'Yes');
    const voteUrl = page.url();
    // The server has handled the save of "No"; its answer never arrives.
    const stored = Promise.withResolvers<undefined>();
    await page.route(
      '**/vote?*',
      async (route) => {
        await route.fetch();
        stored.resolve(undefined);
      },
      { times: 1 },
    );

    await joinPage.voteGroup(0).getByText('No', { exact: true }).click();
    await stored.promise;
    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await page.goto('/');

    // The Vote is sent while the page goes away, so it may arrive after the next page.
    await expect(async () => {
      await page.goto(voteUrl);
      await expect(joinPage.voteRadio('Yes')).toBeChecked({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
  });

  test('a Vote is saved when the Player leaves before its save has reached the server', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.waitForLoadState('load');
    const voteUrl = page.url();
    const left = Promise.withResolvers<undefined>();
    await page.route(
      '**/vote?*',
      async (route) => {
        await left.promise;
        await route.continue();
      },
      { times: 1 },
    );

    const sent = page.waitForRequest((request) => request.method() === 'POST');
    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    await sent;
    await page.goto('/');
    left.resolve(undefined);

    await expect(async () => {
      await page.goto(voteUrl);
      await expect(joinPage.voteRadio('Yes')).toBeChecked({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
  });

  test('a Vote chosen before the script has loaded is saved', async ({ page }) => {
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    const releaseScript = await holdBack(page, '**/assets/js/main.js');
    // Not join(): it waits for the script.
    await joinPage.identify('Alice');
    await expect(joinPage.voteHeading).toBeVisible();

    await joinPage.voteGroup(0).getByText('Yes', { exact: true }).click();
    const saved = joinPage.waitForVoteSave();
    releaseScript();
    await saved;

    await expect(joinPage.savedMessage).toBeVisible();
    await page.reload();
    await expect(joinPage.voteRadio('Yes')).toBeChecked();
  });

  test('Delete and Copy work before the page has fully loaded', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const releaseLoadEvent = await holdBackLoadEvent(page);
    await page.goto(session.editUrl, { waitUntil: 'domcontentloaded' });

    await editPage.deleteButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeVisible();
    await editPage.deleteCancelButton(0).click();
    await expect(editPage.deleteDialog(0)).toBeHidden();

    await page.getByRole('button', { name: /^Copy/ }).first().click();
    await expect(editPage.clipboardStatus).toHaveText('Copied to clipboard');
    await expectStillLoading(page);
    releaseLoadEvent();
  });

  test('the generator keeps a Venue chosen before the page has fully loaded', async ({ page }) => {
    const { session, editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await editPage.openAddDates();
    await editPage.generateVenueSelect.selectOption('2');
    await editPage.generateProposedDates([{ weekday: 6, time: '08:00 pm' }]);
    await expect(page.getByRole('paragraph').filter({ hasText: /\d+ dates? added/ })).toBeVisible();

    const releaseLoadEvent = await holdBackLoadEvent(page);
    await page.goto(session.editUrl, { waitUntil: 'domcontentloaded' });
    await editPage.openAddDates();
    await editPage.generateVenueSelect.selectOption('3');
    await expectStillLoading(page);
    releaseLoadEvent();

    // The remembered time shows that the prefill has run.
    await expect(editPage.generateTimeInput(5)).toHaveValue('08:00 pm');
    await expect(editPage.generateVenueSelect).toHaveValue('3');
  });

  test('the spinner goes away when the connection is lost during a change', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const connectionLost = Promise.withResolvers<undefined>();
    await page.route('**/refresh-clashes?*', async (route) => {
      await connectionLost.promise;
      await route.abort('internetdisconnected');
    });

    await page.getByRole('button', { name: 'Refresh schedule check' }).click();
    await expect(editPage.spinner).toBeVisible();
    connectionLost.resolve(undefined);

    await expect(editPage.spinner).toBeHidden();
    await expect(editPage.proposedDateRows).toHaveCount(1);
  });
});

test.describe('A Vote that was refused', () => {
  for (const { place, dateIndex } of [
    { place: 'at the top of the page', dateIndex: 0 },
    { place: 'on a scrolled page', dateIndex: 3 },
  ]) {
    test(`the message moves nothing, so the next tap hits its option (${place})`, async ({
      page,
    }) => {
      await setViewport(page, 'phone');
      const { session } = await EditPage.createSession(page, [
        '2027-01-14T20:00',
        '2027-01-15T20:00',
        '2027-01-16T20:00',
        '2027-01-17T20:00',
        '2027-01-18T20:00',
        '2027-01-19T20:00',
      ]);
      const joinPage = await new JoinPage(page).goto(session.homeHref);
      await joinPage.join('Alice');
      await page.waitForLoadState('load');
      const group = joinPage.voteGroup(dateIndex);
      if (dateIndex > 0) {
        await group.evaluate((element) => {
          element.scrollIntoView({ block: 'center' });
        });
      }
      // An unknown Postponement: the server refuses the save and names the reason.
      await page.route(
        '**/vote?*',
        (route) =>
          route.continue({
            url: route
              .request()
              .url()
              .replace(/join\/[^/]+/, 'join/unknown'),
          }),
        { times: 1 },
      );
      const alert = page.getByRole('alert');
      const yes = group.getByText('Yes', { exact: true });
      // `hover()` waits until the layout is settled and may scroll: before measuring, not after.
      await waitForIdle(page);
      await yes.hover();
      const no = await boxOf(group.getByText('No', { exact: true }));

      await yes.click();
      await expect(alert).toBeInViewport({ ratio: 1 });
      // At a point, like a finger: `click()` would look for the option's new place.
      await page.mouse.click(no.x + no.width / 2, no.y + no.height / 2);

      await expect(group.getByRole('radio', { name: 'No', exact: true })).toBeChecked();
      await expect(joinPage.savedMessage).toBeVisible();
      await expect(alert).toHaveCount(0);
      // Within 5 px: the message is at least 68 px high.
      expect((await boxOf(group.getByText('No', { exact: true }))).y).toBeCloseTo(no.y, -1);
    });
  }
});

test.describe('A change that gets no answer', () => {
  test('a Vote: the message shows, the choice stays, and picking it again saves it', async ({
    page,
  }) => {
    const joinPage = await openPollWithSavedYes(page);
    const no = joinPage.voteGroup(0).getByText('No', { exact: true });
    const connectionLost = Promise.withResolvers<undefined>();
    await page.route(
      '**/vote?*',
      async (route) => {
        await connectionLost.promise;
        await route.abort('internetdisconnected');
      },
      { times: 1 },
    );

    await no.click();
    await expect(joinPage.savingIndicator).toBeVisible();
    connectionLost.resolve(undefined);

    await expect(page.getByRole('alert')).toHaveText(NOT_SAVED);
    await expect(joinPage.voteRadio('No')).toBeChecked();
    await expect(joinPage.savedMessage).toBeHidden();
    await expect(joinPage.savingIndicator).toBeHidden();
    await expect(page).toBeAccessible();

    await no.click();

    await expect(joinPage.savedMessage).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.reload();
    await expect(joinPage.voteRadio('No')).toBeChecked();
  });

  test('a Vote without an answer in time: the message shows', async ({ page }) => {
    const joinPage = await openPollWithSavedYes(page);
    await setHtmxTimeout(page, 2000);
    const release = await holdBack(page, '**/vote?*');

    await joinPage.voteGroup(0).getByText('No', { exact: true }).click();
    await expect(joinPage.savingIndicator).toBeVisible();

    await expect(page.getByRole('alert')).toHaveText(NOT_SAVED);
    await expect(joinPage.voteRadio('No')).toBeChecked();
    await expect(joinPage.savingIndicator).toBeHidden();
    await expect(joinPage.spinner).toBeHidden();
    release();
  });

  test('a captain page: the message shows until the next change is saved', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await page.route('**/edit/**', (route) => route.abort('internetdisconnected'), { times: 1 });

    await editPage.hideButton(0).click();

    await expect(page.getByRole('alert')).toHaveText(NOT_SAVED);
    await expect(editPage.hideButton(0)).toBeFocused();
    await expect(page).toBeAccessible();

    await editPage.hideButton(0).click();

    await expect(editPage.showButton(0)).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('Delete: the dialog closes, so the message is announced, and focus is back on Delete', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await page.route('**/edit/**', (route) => route.abort('internetdisconnected'), { times: 1 });

    await editPage.deleteProposedDate(0);

    await expect(page.getByRole('alert')).toHaveText(NOT_SAVED);
    await expect(editPage.deleteDialog(0)).toBeHidden();
    await expect(editPage.deleteButton(0)).toBeFocused();
  });

  test('"Set all" on a scrolled page: its buttons stay usable below the message', async ({
    page,
  }) => {
    await setViewport(page, 'phone');
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-15T20:00',
      '2027-01-16T20:00',
      '2027-01-17T20:00',
      '2027-01-18T20:00',
      '2027-01-19T20:00',
    ]);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.waitForLoadState('load');
    await joinPage.voteGroup(5).scrollIntoViewIfNeeded();
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    const setAllNo = joinPage.setAllControls.getByRole('button', { name: 'Set all: No' });

    await setAllNo.click();

    const alert = page.getByRole('alert');
    await expect(alert).toHaveText(NOT_SAVED);
    await expect(alert).toBeInViewport({ ratio: 1 });
    const [message, button] = [await boxOf(alert), await boxOf(setAllNo)];
    expect(button.y).toBeGreaterThan(message.y + message.height);

    await setAllNo.click();

    await expect(joinPage.savedMessage).toBeVisible();
    await expect(alert).toHaveCount(0);
  });
});

/**
 * Chooses Availability and at once Date again, by keyboard. The answer to the first
 * choice arrives first.
 */
async function expectLastSortChoiceWins(
  page: Page,
  captainPage: EditPage | OpponentPage,
): Promise<void> {
  const releaseFirst = await holdBack(page, '**/*sort=availability*');
  const releaseLast = await holdBack(page, '**/*sort=date*');
  const firstEnded = Promise.race([
    page.waitForEvent('requestfinished', (request) => request.url().includes('sort=availability')),
    page.waitForEvent('requestfailed', (request) => request.url().includes('sort=availability')),
  ]);
  const lastSent = page.waitForRequest('**/*sort=date*');

  await captainPage.sortRadio('Date').press('ArrowRight');
  await expect(captainPage.sortRadio('Availability')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await lastSent;
  releaseFirst();
  await firstEnded;
  releaseLast();

  await expect(page).toHaveURL(/sort=date/);
  await expect(captainPage.sortRadio('Date')).toBeChecked();
  await expect(captainPage.sortRadio('Date')).toBeFocused();
  await expect(captainPage.groupHeads.filter({ hasText: 'Not playable' })).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
}

test.describe('Two sort orders chosen in quick succession', () => {
  test('the last one wins on the Organizer page', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-15T20:00',
    ]);

    await expectLastSortChoiceWins(page, editPage);
  });

  test('the last one wins on the Opponent Captain page', async ({ page }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-15T20:00',
    ]);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);

    await expectLastSortChoiceWins(page, opponentPage);
  });
});

test.describe('A link or a new sort order that gets no answer', () => {
  test('a link: the message shows until the page loads, and typed text stays', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const editUrl = page.url();
    await editPage.openAddDates();
    await editPage.proposedDateTimeInput.fill('16.01.2027 20:00');
    const startPage = new StartPage(page);
    await page.route('/', (route) => route.abort('internetdisconnected'), { times: 1 });

    await startPage.logoLink.click();

    await expect(page.getByRole('alert')).toHaveText(NOT_LOADED);
    await expect(startPage.logoLink).toBeFocused();
    await expect(startPage.spinner).toBeHidden();
    await expect(editPage.proposedDateTimeInput).toHaveValue('16.01.2027 20:00');
    expect(page.url()).toBe(editUrl);
    await expect(page).toBeAccessible();

    // The message lies on the logo; a press closes it.
    await page.getByRole('alert').click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await startPage.logoLink.click();

    await expect(startPage.scrapeLink).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page).toHaveURL('/');
  });

  for (const size of ['phoneSmall', 'phone', 'desktop'] as const) {
    test(`the message leaves the button under the header free to press again (${size})`, async ({
      page,
    }) => {
      await setViewport(page, size);
      const startPage = await new StartPage(page).goto();
      await waitForIdle(page);
      await page.route('**/create/scrape', (route) => route.abort('internetdisconnected'), {
        times: 1,
      });
      const button = await boxOf(startPage.scrapeLink);
      // At a point, like a finger: `click()` would wait until nothing covers the button.
      const press = (): Promise<void> =>
        page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);

      await press();
      await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
      await expectNoOverlap(page.getByRole('alert'), startPage.scrapeLink);
      await press();

      await expect(new ScrapePage(page).heading).toBeVisible();
      await expect(page.getByRole('alert')).toHaveCount(0);
    });
  }

  test('"Select" in the wizard: the message shows, and pressing it again opens the Postponement', async ({
    page,
  }) => {
    const scrapePage = await new ScrapePage(page).goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading).toBeVisible();
    await page.route('**/create/scrape/match', (route) => route.abort('internetdisconnected'), {
      times: 1,
    });

    await scrapePage.selectButton('14.01.2027').click();

    await expect(page.getByRole('alert')).toHaveText(NOT_LOADED);
    await expect(scrapePage.selectButton('14.01.2027')).toBeFocused();

    await scrapePage.selectButton('14.01.2027').click();

    await expect(new EditPage(page).heading).toHaveText('Ostermundigen vs Thun');
  });

  test('a link without an answer in time: the message shows', async ({ page }) => {
    const startPage = await new StartPage(page).goto();
    await setHtmxTimeout(page, 2000);
    const release = await holdBack(page, '**/create/scrape');

    await startPage.scrapeLink.click();
    await expect(startPage.spinner).toBeVisible();

    await expect(page.getByRole('alert')).toHaveText(NOT_LOADED);
    await expect(startPage.spinner).toBeHidden();
    await expect(page).toHaveURL('/');
    release();
  });

  test('a page the user no longer waits for: no message on the page they chose instead', async ({
    page,
  }) => {
    const startPage = await new StartPage(page).goto();
    const connectionLost = Promise.withResolvers<undefined>();
    await page.route('/', async (route) => {
      await connectionLost.promise;
      await route.abort('internetdisconnected');
    });

    await startPage.logoLink.click();
    await expect(startPage.spinner).toBeVisible();
    await startPage.scrapeLink.click();
    await expect(new ScrapePage(page).heading).toBeVisible();
    connectionLost.resolve(undefined);

    // The spinner goes when the lost request has ended, after its error was reported.
    await expect(startPage.spinner).toBeHidden();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('the sort order on the Organizer page: the message shows, and the choice matches the list', async ({
    page,
  }) => {
    const { editPage } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);
    const heads = await editPage.groupHeads.allTextContents();
    const editUrl = page.url();
    await page.route('**/edit/**', (route) => route.abort('internetdisconnected'), { times: 1 });

    await editPage.sortBy('Availability');

    await expect(page.getByRole('alert')).toHaveText(NOT_LOADED);
    await expect(editPage.sortRadio('Date')).toBeChecked();
    await expect(editPage.groupHeads).toHaveText(heads);
    expect(page.url()).toBe(editUrl);

    await editPage.sortBy('Availability');

    await expect(page).toHaveURL(/sort=availability/);
    await expect(editPage.sortRadio('Availability')).toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('the sort order by keyboard on the Opponent Captain page: no answer in time, then the same key again', async ({
    page,
  }) => {
    const { session } = await EditPage.createSession(page, [
      '2027-01-14T20:00',
      '2027-01-16T18:00',
    ]);
    const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
    await opponentPage.sortBy('Availability');
    await expect(page).toHaveURL(/sort=availability/);
    await setHtmxTimeout(page, 500);
    const release = await holdBack(page, '**/opponent/**');

    await opponentPage.sortRadio('Availability').press('ArrowLeft');

    await expect(page.getByRole('alert')).toHaveText(NOT_LOADED);
    await expect(opponentPage.sortRadio('Availability')).toBeChecked();

    await setHtmxTimeout(page, 60_000);
    release();
    await page.keyboard.press('ArrowLeft');

    await expect(page).toHaveURL(/sort=date/);
    await expect(opponentPage.sortRadio('Date')).toBeChecked();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
