import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';
import { opponentTeamInviteHref, seedSession } from '../seed-session';
import { setToday } from '../test-clock';
import type { SessionFixture } from '../test-session';
import { isoToLocaleDateTokens, isoToLocaleTokens } from './locale-tokens';
import { OpponentPage } from './OpponentPage';
import { SCHEDULE_CHIP } from './schedule-chip';

// The wizard's Matches step that backs every e2e session: MTTV 2026/27 → O40
// 1. Liga → Ostermundigen. The return match (14.01.2027) has Ostermundigen as
// the home side, so the organizer claims the home team — the same orientation
// the manual create path used.
const SCRAPE_MATCHES_URL =
  '/create/scrape/matches?championship=MTTV%2026%2F27&group=219397&teamtable=1732193'
  + '&teamName=Ostermundigen&groupName=O40%201.%20Liga&leagueName=MTTV%202026%2F27';
// The same team in a championship without a season: no window to scrape the
// home club's matches in, so Venue Occupancy is never checked.
const UNCHECKED_VENUE_MATCHES_URL =
  '/create/scrape/matches?championship=Sommerliga&group=219397&teamtable=1732193'
  + '&teamName=Ostermundigen&groupName=O40%201.%20Liga&leagueName=Sommerliga';
const SCRAPE_MATCH = '14.01.2027';

export interface CreateSessionOptions {
  /** The server's "today" for this context, an ISO instant (`setToday`). */
  today?: string;
  /** The fixture Match to postpone, by its date (`dd.mm.yyyy`); default 14.01.2027. */
  match?: string;
  /** Another name for the guest (opponent) team; default the fixture's. */
  guestTeam?: string;
}

function isDateList(value: readonly string[] | CreateSessionOptions): value is readonly string[] {
  return Array.isArray(value);
}

export class EditPage {
  constructor(private readonly page: Page) {}

  async goto(url?: string): Promise<EditPage> {
    await this.page.goto(url ?? this.page.url());
    return this;
  }

  /**
   * Mints a Postponement with the scrape wizard's own requests (`seedSession`,
   * no wizard page is rendered) and lands on its edit page.
   * Without dates it stays a Draft, which renders no sharing links, so only
   * the edit page comes back; with dates the sharing links are read as well.
   * `today` moves the server's clock for this context before scraping (see
   * `setToday`); `match` picks another fixture Match by its date, which then
   * has to be in the Selection Window on that day.
   */
  static async createSession(
    page: Page,
    options?: CreateSessionOptions,
  ): Promise<{ editPage: EditPage }>;
  static async createSession(
    page: Page,
    dates: readonly [string, ...string[]],
    options?: CreateSessionOptions,
  ): Promise<{ session: SessionFixture; editPage: EditPage }>;
  static async createSession(
    page: Page,
    datesOrOptions: readonly string[] | CreateSessionOptions = [],
    maybeOptions: CreateSessionOptions = {},
  ): Promise<{ session?: SessionFixture; editPage: EditPage }> {
    const [dates, options] = isDateList(datesOrOptions)
      ? [datesOrOptions, maybeOptions]
      : [[], datesOrOptions];
    if (options.today !== undefined) {
      await setToday(page, options.today);
    }
    const editPage = await EditPage.seeded(
      page,
      SCRAPE_MATCHES_URL,
      options.match ?? SCRAPE_MATCH,
      dates,
      options.guestTeam,
    );
    return dates.length > 0 ? { session: await editPage.readSession(), editPage } : { editPage };
  }

  private static async seeded(
    page: Page,
    matchesUrl: string,
    match: string,
    dates: readonly string[],
    guestTeam?: string,
  ): Promise<EditPage> {
    const editPage = await new EditPage(page).goto(
      await seedSession(page, matchesUrl, match, dates, guestTeam),
    );
    await expect(editPage.proposedDateRows).toHaveCount(dates.length);
    return editPage;
  }

  /**
   * Mints a Postponement in a championship without a season ("Sommerliga"):
   * there is no window to scrape the home club's matches in, so Venue
   * Occupancy is never checked. Adds one Proposed Date.
   */
  static async createSessionWithUncheckedVenue(page: Page, date: string): Promise<EditPage> {
    return EditPage.seeded(page, UNCHECKED_VENUE_MATCHES_URL, SCRAPE_MATCH, [date]);
  }

  /**
   * Reads the sharing links (rendered once a Proposed Date exists) and the
   * opponent team's link from the opponent captain page; the browser stays on
   * the edit page.
   */
  async readSession(): Promise<SessionFixture> {
    const homeHref = await this.homeInviteLink.getAttribute('href');
    if (!homeHref) {
      throw new Error('home invitation link was not rendered');
    }

    const opponentCaptainHref = await this.opponentCaptainInviteLink.getAttribute('href');
    if (!opponentCaptainHref) {
      throw new Error('opponent captain link was not rendered');
    }

    // The away invite link lives on the opponent captain page.
    const editUrl = this.page.url();
    const awayHref = await opponentTeamInviteHref(this.page, opponentCaptainHref);
    if (!awayHref) {
      throw new Error('away invitation link was not rendered on the opponent page');
    }

    const url = new URL(homeHref);
    const id = url.pathname.split('/')[2] ?? '';
    const homeToken = url.searchParams.get('token') ?? '';
    const awayUrl = new URL(awayHref);
    const awayToken = awayUrl.searchParams.get('token') ?? '';

    return { id, homeToken, awayToken, opponentCaptainHref, homeHref, awayHref, editUrl };
  }

  // The page h1 is the match-up; the original date and the status sit on the
  // line beneath it.
  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  get spinner(): Locator {
    return this.page.locator('#global-spinner');
  }

  get status(): Locator {
    return this.page.getByText(/^Status: /);
  }

  // The collapsible role instructions block on the organizer page.
  get workflowInstructions(): Locator {
    return this.page.locator('#organizer-workflow');
  }

  get changeMatchDetailsLink(): Locator {
    return this.page.getByRole('link', { name: 'Change match details' });
  }

  // The one-line bookmark reminder under the page head.
  get bookmarkReminder(): Locator {
    return this.page.getByText('Bookmark this page. It is the only way back to this postponement.');
  }

  // The link to the page itself, inside the bookmark reminder.
  get bookmarkLink(): Locator {
    return this.bookmarkReminder.getByRole('link', { name: 'My organizer link' });
  }

  get bookmarkCopyButton(): Locator {
    return this.bookmarkReminder.getByRole('button', { name: 'Copy the page address' });
  }

  get playerItems(): Locator {
    return this.playersDisclosure.getByRole('listitem');
  }

  // A team's roster list, named after the team ("Ostermundigen").
  playerList(team: string): Locator {
    return this.page.getByRole('list', { name: team });
  }

  playerItem(name: string): Locator {
    // ponytail: scope to the roster list — the restored own-team vote table also
    // renders player names (as column headers inside a closed disclosure), so a
    // bare getByText would match a hidden table header first.
    return this.playerItems.filter({ hasText: name });
  }

  // "Players": the closed disclosure at the bottom with both rosters and the add forms.
  get playersDisclosure(): Locator {
    return this.disclosure('Players');
  }

  // Each add-player form is named after its team's heading ("Ostermundigen", the fixtures' organizer team).
  addPlayerForm(team = 'Ostermundigen'): Locator {
    return this.playersDisclosure.getByRole('form', { name: team });
  }

  playerNameInput(team?: string): Locator {
    return this.addPlayerForm(team).getByLabel('New player name');
  }

  addPlayerButton(team?: string): Locator {
    return this.addPlayerForm(team).getByRole('button', { name: 'Add player' });
  }

  async addPlayer(name: string, team?: string): Promise<void> {
    await this.openDisclosure(this.playersDisclosure);
    await this.playerNameInput(team).fill(name);
    await this.addPlayerButton(team).click();
  }

  // A page-level disclosure (`<details>`) by its summary's h2.
  disclosure(title: string): Locator {
    return this.page
      .getByRole('group')
      .filter({ has: this.page.getByRole('heading', { name: title, exact: true, level: 2 }) });
  }

  async openDisclosure(details: Locator): Promise<void> {
    if ((await details.getAttribute('open')) === null) {
      await details.locator('summary').first().click();
    }
  }

  get proposedDateTimeInput(): Locator {
    return this.page.getByLabel('Date & time', { exact: true });
  }

  get addProposedDateButton(): Locator {
    return this.page.getByRole('button', { name: 'Add proposed date' });
  }

  // The single-date form's venue; the generator has a second "Venue" select.
  get addDateVenueSelect(): Locator {
    return this.page
      .locator('form')
      .filter({ has: this.proposedDateTimeInput })
      .getByRole('combobox', { name: 'Venue' });
  }

  get pickerButton(): Locator {
    return this.page.getByRole('button', { name: 'Open calendar', exact: true });
  }

  // The redesigned rail carries the week-grouped date list in a single section;
  // the add-date form and the date rows are all scoped under it.
  get proposedDateList(): Locator {
    return this.page.locator('#proposed-dates-management');
  }

  // The dense date rows — the index space every per-date control (votable,
  // confirm, delete) uses.
  get proposedDateRows(): Locator {
    return this.proposedDateList.locator('.date-row');
  }

  // One ISO-week divider per week the proposed dates span.
  get weekHeads(): Locator {
    return this.proposedDateList.locator('.week-head');
  }

  get generateForm(): Locator {
    return this.page.getByRole('form', {
      name: /^(Generate proposed dates|Mehrere Termine vorschlagen)$/,
    });
  }

  // The date-cell is split across `.date-day/.date-num/.date-time/.date-year`
  // spans, so reconstruct a single parseable datetime string per row
  // (e.g. "January 14 2027 8:00 PM").
  async proposedDateDisplays(): Promise<string[]> {
    return this.proposedDateRows.locator('.date-cell').evaluateAll((els) =>
      els.map((el) => {
        const num = el.querySelector('.date-num')?.textContent ?? '';
        const year = el.querySelector('.date-year')?.textContent ?? '';
        const time = el.querySelector('.date-time')?.textContent ?? '';
        return `${num} ${year} ${time}`.trim();
      }),
    );
  }

  // From Voting on, both add forms sit behind the "Add dates" button at the
  // "Proposed dates" heading. In Draft they are plain sections and there is no button.
  get addDatesButton(): Locator {
    return this.page.getByRole('button', { name: /^(Add dates|Termine hinzufügen)$/ });
  }

  async openAddDates(): Promise<void> {
    if ((await this.addDatesButton.count()) === 0) {
      return;
    }
    if ((await this.addDatesButton.getAttribute('aria-expanded')) !== 'true') {
      await this.addDatesButton.click();
    }
  }

  // One time and one venue-limit control per weekday row, named "Time (Mo)" / "Venue occupancy limit (Mo)".
  get generateTimeInputs(): Locator {
    return this.generateForm.getByRole('textbox', { name: /^(Time|Uhrzeit) \(/ });
  }

  get generateVenueLimitSelects(): Locator {
    return this.generateForm.getByRole('combobox', {
      name: /^(Venue occupancy limit|Hallenbelegungslimit) \(/,
    });
  }

  generateTimeInput(index: number): Locator {
    return this.generateTimeInputs.nth(index);
  }

  // One time-only picker trigger per weekday row (aria-label set per locale).
  get generateTimePickerButtons(): Locator {
    return this.generateForm.getByRole('button', { name: /^Open time picker \(/ });
  }

  generateTimePickerButton(index: number): Locator {
    return this.generateTimePickerButtons.nth(index);
  }

  get generateSubmitButton(): Locator {
    // ponytail: "Generate" matches two buttons (the submit and a future nav
    // breadcrumb) — scope to the generator form to disambiguate.
    return this.generateForm.getByRole('button', { name: 'Generate', exact: true });
  }

  get fromDateInput(): Locator {
    return this.generateForm.getByLabel('From', { exact: true });
  }

  get toDateInput(): Locator {
    return this.generateForm.getByLabel('To', { exact: true });
  }

  get fromDatePickerButton(): Locator {
    return this.generateForm.getByRole('button', { name: 'Open calendar for the From date' });
  }

  get toDatePickerButton(): Locator {
    return this.generateForm.getByRole('button', { name: 'Open calendar for the To date' });
  }

  get fromDateError(): Locator {
    return this.page.locator('#fromDate-error');
  }

  get toDateError(): Locator {
    return this.page.locator('#toDate-error');
  }

  // The generator's From/To are locale-token text fields; convert the ISO date
  // argument to the page's date tokens (en-US month-first default) before
  // filling, so callers keep passing plain ISO dates.
  private async dateTokens(isoDate: string): Promise<string> {
    const lang = await this.page.locator('html').getAttribute('lang');
    return isoToLocaleDateTokens(lang, isoDate);
  }

  async fillFromDate(isoDate: string): Promise<void> {
    await this.fromDateInput.fill(await this.dateTokens(isoDate));
  }

  async fillToDate(isoDate: string): Promise<void> {
    await this.toDateInput.fill(await this.dateTokens(isoDate));
  }

  // The generator form's venue dropdown (the single-date form carries a second
  // select with the same "Venue" label, so scope to the generator here).
  get generateVenueSelect(): Locator {
    return this.generateForm.getByLabel(/^(Venue|Halle)$/);
  }

  async generateProposedDates(
    rows: {
      weekday: number;
      time: string;
    }[],
  ): Promise<void> {
    // Fixed Monday-Sunday grid: weekday N maps to row index N-1.
    for (const row of rows) {
      await this.generateTimeInput(row.weekday - 1).fill(row.time);
    }
    await this.generateSubmitButton.click();
  }

  get homeInviteLink(): Locator {
    return this.page.locator('a[href*="/home?token="]');
  }

  get opponentCaptainInviteLink(): Locator {
    return this.page.locator('a[href*="/opponent/"]');
  }

  get exportCalendarLink(): Locator {
    return this.page.getByRole('link', { name: 'Export as calendar (.ics)' });
  }

  get clipboardStatus(): Locator {
    return this.page.locator('#clipboard-status');
  }

  // ---- Vote dots: the own team's votes on a date row, expandable to names. ----
  voteDotCount(dateIndex: number): Locator {
    return this.proposedDateRows.nth(dateIndex).getByText(/^\d+\/\d+ voted$/);
  }

  // The dots line is the summary of a disclosure listing the own team's players and votes.
  ownTeamVotes(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('group')
      .filter({ has: this.page.locator('summary', { hasText: 'Your team votes' }) });
  }

  ownTeamVotesSummary(dateIndex: number): Locator {
    return this.ownTeamVotes(dateIndex).locator('summary');
  }

  ownTeamVoteItems(dateIndex: number): Locator {
    return this.ownTeamVotes(dateIndex).getByRole('listitem');
  }

  // Both teams' schedule result: a chip that opens a popup naming both teams.
  scheduleChip(dateIndex: number): Locator {
    return this.proposedDateRows.nth(dateIndex).getByRole('button', { name: SCHEDULE_CHIP });
  }

  // Venue Occupancy at its limit: a chip that opens a popup with the occupying matches.
  occupancyChip(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('button', { name: /^Venue limit reached: / });
  }

  /** The matches in a chip's open popup; none while it is closed. */
  popupMatches(dateIndex: number): Locator {
    return this.proposedDateRows.nth(dateIndex).getByRole('listitem').filter({ hasText: ' vs ' });
  }

  // Confirmed: the Proposed Dates other than the confirmed one, in a closed disclosure.
  get otherProposedDates(): Locator {
    return this.disclosure('Other proposed dates');
  }

  // ---- "Votes by player": one closed disclosure, a table per team named after the team. ----
  get votesByPlayer(): Locator {
    return this.disclosure('Votes by player');
  }

  votesTable(team: string): Locator {
    return this.votesByPlayer.getByRole('table', { name: team });
  }

  get sortControl(): Locator {
    return this.page.getByRole('radiogroup', { name: 'Sort by' });
  }

  sortRadio(name: 'Date' | 'Availability'): Locator {
    return this.sortControl.getByRole('radio', { name });
  }

  async sortBy(name: 'Date' | 'Availability'): Promise<void> {
    // beer.css hides native radios; toggle via the visible label text.
    await this.sortControl.getByText(name, { exact: true }).click();
  }

  // Availability bands ("Full strength (2)") and ISO-week groups share `.week-head`.
  get groupHeads(): Locator {
    return this.proposedDateList.locator('.week-head');
  }

  homeCopyButton(): Locator {
    return this.page
      .locator('.invite span')
      .filter({ has: this.homeInviteLink })
      .locator('button.copy-btn');
  }

  // Row controls are named "<action> · <date>"; the visible text is the action
  // (English or German).
  hideButton(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('button', { name: /^(Hide|Ausblenden) · / });
  }

  showButton(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('button', { name: /^(Show|Einblenden) · / });
  }

  /** Hide on a votable date, Show on a hidden one. */
  visibilityButton(dateIndex: number): Locator {
    return this.hideButton(dateIndex).or(this.showButton(dateIndex));
  }

  async addProposedDate(dt: string): Promise<void> {
    const lang = await this.page.locator('html').getAttribute('lang');
    await this.openAddDates();
    await this.proposedDateTimeInput.fill(isoToLocaleTokens(lang, dt));
    await this.addProposedDateButton.click();
  }

  async toggleVotable(dateIndex: number): Promise<void> {
    await this.visibilityButton(dateIndex).click();
  }

  confirmButton(dateIndex: number): Locator {
    // The accessible name carries the row's date ("Confirm date · Tu, Sep 1,
    // …"), so match on the control substring rather than the full name.
    return this.proposedDateRows.nth(dateIndex).getByRole('button', { name: 'Confirm date' });
  }

  deleteButton(dateIndex: number): Locator {
    // The opener names its date; the dialog's own "Delete" does not.
    return this.proposedDateRows.nth(dateIndex).getByRole('button', { name: /^Delete · / });
  }

  deleteDialog(dateIndex: number): Locator {
    return this.proposedDateRows.nth(dateIndex).getByRole('dialog');
  }

  deleteConfirmButton(dateIndex: number): Locator {
    return this.deleteDialog(dateIndex).getByRole('button', { name: 'Delete' });
  }

  deleteCancelButton(dateIndex: number): Locator {
    return this.deleteDialog(dateIndex).getByRole('button', { name: 'Cancel' });
  }

  async deleteProposedDate(dateIndex: number): Promise<void> {
    await this.deleteButton(dateIndex).click();
    await this.deleteConfirmButton(dateIndex).click();
  }

  reopenButton(): Locator {
    return this.page.getByRole('button', { name: 'Reopen' });
  }

  reopenedCountNote(): Locator {
    return this.page.getByText(/Times reopened/);
  }

  async confirmDate(dateIndex: number): Promise<void> {
    await this.confirmButton(dateIndex).click();
  }

  async reopen(): Promise<void> {
    await this.reopenButton().click();
  }

  async getOpponentTeamInviteHref(): Promise<string> {
    const captainHref = (await this.opponentCaptainInviteLink.getAttribute('href')) ?? '';
    const opponentPage = new OpponentPage(this.page);
    await opponentPage.goto(captainHref);
    return (await opponentPage.teamInviteLink.getAttribute('href')) ?? '';
  }
}
