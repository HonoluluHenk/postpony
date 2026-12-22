import { expect, test } from './fixtures';
import { EditPage, JoinPage, ScrapePage } from './pages';
import { isoToLocaleTokens } from './pages/locale-tokens';
import { setToday } from './test-clock';
import { waitForIdle } from './wait-for-idle';

/**
 * Full-flow tests for the schedule clash feature (issue 07): a scrape-created
 * match shows clash lines and the clean-check state on the edit page, while the
 * vote page hides clash info entirely. Every Postponement is now minted through
 * the scrape wizard, so no session lacks click-tt identities — there is no
 * reachable "not checked" state to assert.
 *
 * The failed-schedule-check degradation (a scrape error must never block
 * adding dates) is NOT covered here: the Playwright webServer env
 * (playwright.config.ts) pins APP_CLICK_TT_FIXTURES_DIR to the complete
 * fixtures dir, and per-test env overrides of the webServer do not exist in
 * Playwright — so no request can ever hit a missing fixture file in this
 * suite. The degradation is covered by handler-level unit tests instead
 * (edit-handlers.spec.ts: "a failed scrape leaves the date clash-free but
 * still saves and renders").
 */
test.describe('Clash checks', () => {
  test('scrape-created match shows clash lines on the edit page only', async ({ page }) => {
    // 1. Scrape the Ostermundigen vs Thun return match (fixture mode; its
    // Planning Window is still open): Thun is the away side.
    const { editPage } = await EditPage.createSession(page);

    // 2. Propose a date that clashes with a game of the away team (Thun):
    // Thun vs Bern plays on 30.01.2027 at 13:00, inside the proposed
    // 12:00 ± 2h window. The check scrapes both teams' schedules
    // (team.html / team-thun.html).
    await editPage.addProposedDate('2027-01-30T12:00');
    await expect(
      page.getByRole('paragraph').filter({ hasText: 'Proposed date added' }),
    ).toBeVisible();
    await expect(
      editPage.proposedDateList.getByText('Team schedule clash (away): 1:00 PM vs Bern', {
        exact: true,
      }),
    ).toBeVisible();
    // Auto-deselected: the clashing date stays in the list with its clash chip,
    // hidden.
    await expect(editPage.showButton(0)).toBeVisible();

    // 3. A second, clean date: no scheduled game within 23.01.2027 18:00 ± 2h.
    await editPage.addProposedDate('2027-01-23T18:00');
    await expect(
      page.getByRole('paragraph').filter({ hasText: 'Proposed date added' }),
    ).toBeVisible();
    // Rows sort chronologically: the clean date (23 Jan) leads, shows the
    // all-clear chip instead of a Clash and stays votable; the clashing date
    // (30 Jan) follows and stays hidden.
    await expect(editPage.proposedDateRows).toHaveCount(2);
    await expect(editPage.proposedDateRows.nth(0).getByText(/Team schedule/)).toHaveCount(0);
    await expect(
      editPage.proposedDateRows.nth(0).getByText('No other matches', { exact: true }),
    ).toBeVisible();
    await expect(editPage.hideButton(0)).toBeVisible();
    await expect(editPage.showButton(1)).toBeVisible();
    // The clashing date still shows its line after the re-check.
    await expect(
      editPage.proposedDateList.getByText('Team schedule clash (away): 1:00 PM vs Bern', {
        exact: true,
      }),
    ).toBeVisible();

    // 4. The manual refresh action exists and keeps the same snapshot.
    await expect(page.getByRole('button', { name: 'Refresh schedule check' })).toBeVisible();

    // 5. Only votable dates reach the polls: the organizer's auto-deselect
    // keeps the clashing date off the opponent's vote page, while the clean
    // date is shown.

    // 6. Vote page hides clash info entirely: neither the clashing date's
    // line nor the clean date's all-clear chip appear in the poll. The away
    // invite link lives on the opponent captain page now.
    const awayHref = await editPage.getOpponentTeamInviteHref();
    const joinPage = await new JoinPage(page).goto(awayHref);
    await joinPage.join('Clash Watcher');
    await expect(
      joinPage.voteForm.getByText('Team schedule clash (away): 1:00 PM vs Bern'),
    ).toHaveCount(0);
    await expect(joinPage.voteForm.getByText(/Team schedule|No other matches/)).toHaveCount(0);
  });

  test('a keyboard re-check keeps the focus on its button, whose tooltip names the new Check Time', async ({
    page,
  }) => {
    // Checked when the date was added, at the suite's pinned time (20.12.2026).
    await EditPage.createSession(page, ['2027-01-23T18:00']);
    const refreshButton = page.getByRole('button', { name: 'Refresh schedule check' });
    // Two days later, 14:05 in Switzerland.
    await setToday(page, '2026-12-22T13:05:00Z');

    await refreshButton.press('Enter');

    await expect(refreshButton).toHaveAccessibleDescription(
      "Re-check both teams' schedules and the venue occupancy on click-tt.ch. Last checked: Tu December 22 2:05 PM 2026.",
    );
    await expect(refreshButton).toBeFocused();
    await expect(
      page.getByRole('tooltip').filter({ hasText: 'Last checked: Tu December 22' }),
    ).toBeVisible();
    await expect(page).toBeAccessible();

    // Dismissed with Escape, the tooltip stays hidden through the next re-check.
    await page.keyboard.press('Escape');
    await setToday(page, '2026-12-23T13:05:00Z');
    await refreshButton.press('Enter');
    await expect(refreshButton).toHaveAccessibleDescription(/Last checked: We December 23/);
    await expect(refreshButton).toBeFocused();
    // A tooltip that came back would still be fading in here.
    await waitForIdle(page);
    await expect(page.getByRole('tooltip')).toBeHidden();
  });

  test('scrape-created match counts venue occupancy for the poll without an edit-page chip below the limit', async ({
    page,
  }) => {
    // 1. Scrape a return match (30.03.2027) where Ostermundigen is the home
    // team: the session then carries Ostermundigen's real club id (33282), so
    // the occupancy check fires against the club-meetings fixture. Its Planning
    // Window reaches the club meeting on the same day.
    const scrapePage = await new ScrapePage(page).goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('30.03.2027').click(),
    ]);

    // 2. Propose a date that overlaps one of the club's other home meetings at
    // the selected venue: the club-meetings fixture has Ostermundigen vs Port
    // on 30.03.2027 20:15 at venue 3, inside the proposed 20:00 ± 2h window.
    const editPage = new EditPage(page);
    const lang = await page.locator('html').getAttribute('lang');
    await editPage.proposedDateTimeInput.fill(isoToLocaleTokens(lang, '2027-03-30T20:00'));
    await editPage.addDateVenueSelect.selectOption('3');
    await editPage.addProposedDateButton.click();

    await expect(
      page.getByRole('paragraph').filter({ hasText: 'Proposed date added' }),
    ).toBeVisible();
    // This date is schedule-clean: only the all-clear chip. One other home
    // match at the venue is below any limit (a single date has none), so
    // Venue Occupancy shows no chip.
    const occupiedRow = editPage.proposedDateRows.nth(0);
    await expect(occupiedRow.getByText(/Team schedule|Venue occupancy|Venue limit/)).toHaveCount(0);
    await expect(occupiedRow.getByText('No other matches', { exact: true })).toBeVisible();
    // Venue Occupancy alone is informational and does not close the date.
    await expect(editPage.hideButton(0)).toBeVisible();

    // 3. The participant poll folds the same count into the legend, without a
    // tooltip button.
    const homeHref = (await editPage.homeInviteLink.getAttribute('href')) ?? '';
    const joinPage = await new JoinPage(page).goto(homeHref);
    await joinPage.join('Occupancy Watcher');
    // The legend carries the venue number and the count as static text.
    await expect(joinPage.voteForm.getByText('(3)')).toBeVisible();
    await expect(joinPage.voteForm.getByText('1 other match')).toBeVisible();
    await expect(
      joinPage.voteForm.getByRole('button', { name: '1 other match at this venue' }),
    ).toHaveCount(0);
  });

  test('a generated venue occupancy limit closes the date; its error chip opens a popup with the conflicting match', async ({
    page,
  }) => {
    const scrapePage = await new ScrapePage(page).goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('30.03.2027').click(),
    ]);

    const editPage = new EditPage(page);
    const tuesdayLimit = editPage.generateForm.getByLabel('Venue occupancy limit (Tu)');
    await expect(tuesdayLimit).toHaveValue('');
    await expect(tuesdayLimit.getByRole('option')).toHaveText(['No limit', '1', '2', '3', '4']);

    await editPage.generateVenueSelect.selectOption('3');
    await editPage.fillFromDate('2027-03-30');
    await editPage.fillToDate('2027-03-31');
    await editPage.generateTimeInput(1).fill('08:00 pm');
    await tuesdayLimit.selectOption('1');
    await editPage.generateSubmitButton.click();

    const occupancyChip = editPage.occupancyChip(0);
    const occupancyMatches = editPage.occupancyMatches(0);
    await expect(occupancyChip).toHaveAccessibleName(/^Venue limit reached: 1 match · Tu, Mar 30/);
    await expect(occupancyChip).toHaveCSS('background-color', 'rgb(253, 236, 236)');
    await expect(editPage.showButton(0)).toBeVisible();
    await expect(occupancyMatches).toHaveCount(0);

    // Keyboard: Enter opens the popup with the match from the stored snapshot, Escape closes it.
    await occupancyChip.press('Enter');
    await expect(occupancyMatches).toHaveText(['8:15 PM Ostermundigen vs Port']);
    await expect(page.getByText('Your venue occupancy limit: 1')).toBeVisible();
    await expect(page).toBeAccessible();
    await page.keyboard.press('Escape');
    await expect(occupancyMatches).toHaveCount(0);
    await expect(occupancyChip).toBeFocused();

    // Pointer: a click on the chip opens it, a click elsewhere closes it.
    await occupancyChip.click();
    await expect(occupancyMatches).toHaveCount(1);
    await editPage.heading.click();
    await expect(occupancyMatches).toHaveCount(0);
  });
});
