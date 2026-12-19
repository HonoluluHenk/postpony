import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';
import type { SessionFixture } from '../test-session';
import { isoToLocaleDateTokens, isoToLocaleTokens } from './locale-tokens';
import { OpponentPage } from './OpponentPage';
import { ScrapePage } from './ScrapePage';

// The fixture drilldown that backs every e2e session: MTTV 2026/27 → O40
// 1. Liga → Ostermundigen. The return match (14.01.2027) has Ostermundigen as
// the home side, so the organizer claims the home team — the same orientation
// the manual create path used.
const SCRAPE_LEAGUE = 'MTTV 2026/27';
const SCRAPE_GROUP = 'O40 1. Liga';
const SCRAPE_TEAM = 'Ostermundigen';
const SCRAPE_MATCH = '14.01.2027';

export class EditPage {
  constructor(private readonly page: Page) {
  }

  async goto(url?: string): Promise<EditPage> {
    await this.page.goto(url ?? this.page.url());
    return this;
  }

  /**
   * Mints a Postponement through the scrape wizard and lands on its edit page.
   * Without dates it stays a Draft, which renders no sharing links, so only
   * the edit page comes back; with dates the sharing links are read as well.
   */
  static async createSession(page: Page): Promise<{ editPage: EditPage }>;
  static async createSession(
    page: Page,
    dates: readonly [string, ...string[]],
  ): Promise<{ session: SessionFixture; editPage: EditPage }>;
  static async createSession(
    page: Page,
    dates: readonly string[] = [],
  ): Promise<{ session?: SessionFixture; editPage: EditPage }> {
    const scrapePage = await new ScrapePage(page)
      .goto();
    await scrapePage.pickLeague(SCRAPE_LEAGUE);
    await scrapePage.pickGroup(SCRAPE_GROUP);
    await scrapePage.pickTeam(SCRAPE_TEAM);
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton(SCRAPE_MATCH)
        .click(),
    ]);
    const editPage = new EditPage(page);

    for (const [i, dt] of dates.entries()) {
      await editPage.addProposedDate(dt);
      await expect(editPage.proposedDateRows)
        .toHaveCount(i + 1);
    }

    return dates.length > 0 ? {session: await editPage.readSession(), editPage} : {editPage};
  }

  /**
   * Reads the sharing links (rendered once a Proposed Date exists) and the
   * opponent team's link from the opponent captain page, then returns to the
   * edit page.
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

    // The away invite link moved to the opponent captain page; read it there,
    // then return to the edit page so callers land on the editor as before.
    const editUrl = this.page.url();
    const awayHref = await this.getOpponentTeamInviteHref();
    if (!awayHref) {
      throw new Error('away invitation link was not rendered on the opponent page');
    }
    await this.goto(editUrl);

    const url = new URL(homeHref);
    const id = url.pathname.split('/')[2] ?? '';
    const homeToken = url.searchParams.get('token') ?? '';
    const awayUrl = new URL(awayHref);
    const awayToken = awayUrl.searchParams.get('token') ?? '';

    return {id, homeToken, awayToken, opponentCaptainHref, homeHref, awayHref, editUrl};
  }

  // The page h1 is the match-up; the original date and the status sit on the
  // line beneath it.
  get heading(): Locator {
    return this.page.getByRole('heading', {level: 1});
  }

  get spinner(): Locator {
    return this.page.locator('#global-spinner');
  }

  get status(): Locator {
    return this.page.locator('#status-chip');
  }

  // The collapsible role instructions block on the organizer page.
  get workflowInstructions(): Locator {
    return this.page.locator('#organizer-workflow');
  }

  get changeMatchDetailsLink(): Locator {
    return this.page.getByRole('link', {name: 'Change match details'});
  }

  // The one-line bookmark reminder under the page head.
  get bookmarkReminder(): Locator {
    return this.page.getByText('Bookmark this page. It is the only way back to this postponement.');
  }

  get bookmarkCopyButton(): Locator {
    return this.bookmarkReminder.getByRole('button', {name: 'Copy the page address'});
  }

  get playerItems(): Locator {
    return this.page.locator('#team-management .list li');
  }

  get homePlayerList(): Locator {
    return this.page.getByRole('list', {name: 'Home team'});
  }

  get awayPlayerList(): Locator {
    return this.page.getByRole('list', {name: 'Away team'});
  }

  playerItem(name: string): Locator {
    // ponytail: scope to the roster list — the restored own-team vote table also
    // renders player names (as column headers inside a closed disclosure), so a
    // bare getByText would match a hidden table header first.
    return this.playerItems.filter({hasText: name});
  }

  async addPlayer(name: string, team: 'home' | 'away' = 'home'): Promise<void> {
    const form = this.page.locator('form[hx-post*="/players"]')
      .filter({
        has: this.page.locator(`input[name="teamId"][value="${team}"]`),
      });
    await form.getByLabel('New player name')
      .fill(name);
    await form.getByRole('button', {name: 'Add player'})
      .click();
  }

  get proposedDateTimeInput(): Locator {
    return this.page.getByLabel('Proposed date & time');
  }

  get addProposedDateButton(): Locator {
    return this.page.getByRole('button', {name: 'Add proposed date'});
  }

  // The single-date form's venue; the generator has a second "Venue" select.
  get addDateVenueSelect(): Locator {
    return this.page.locator('form')
      .filter({has: this.proposedDateTimeInput})
      .getByRole('combobox', {name: 'Venue'});
  }

  get pickerButton(): Locator {
    return this.page.getByRole('button', {name: 'Open calendar', exact: true});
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
    return this.page.getByRole('form', {name: /^(Generate proposed dates|Mehrere Termine vorschlagen)$/});
  }

  // The date-cell is split across `.date-day/.date-num/.date-time/.date-year`
  // spans, so reconstruct a single parseable datetime string per row
  // (e.g. "March 5 2026 8:00 PM").
  async proposedDateDisplays(): Promise<string[]> {
    return this.proposedDateRows.locator('.date-cell')
      .evaluateAll((els) => els.map((el) => {
        const num = el.querySelector('.date-num')?.textContent ?? '';
        const year = el.querySelector('.date-year')?.textContent ?? '';
        const time = el.querySelector('.date-time')?.textContent ?? '';
        return `${num} ${year} ${time}`.trim();
      }));
  }

  // From Voting on, the generator lives in a disclosure that closes on phones.
  // Call this before reading the time grid at a phone/tablet width. In Draft
  // the generator is a plain section, so there is nothing to open.
  async openGenerateForm(): Promise<void> {
    // The Organizer actions dialog repeats the label as a link; the disclosure is the summary.
    const summary = this.page.locator('summary')
      .filter({hasText: /^(Generate proposed dates|Mehrere Termine vorschlagen)$/});
    if (await summary.count() === 0) {
      return;
    }
    const isOpen = await summary.evaluate((element) => element.parentElement?.hasAttribute('open') ?? false);
    if (!isOpen) {
      await summary.click();
    }
  }

  // One time and one venue-limit control per weekday row, named "Time (Mo)" / "Venue match limit (Mo)".
  get generateTimeInputs(): Locator {
    return this.generateForm.getByRole('textbox', {name: /^(Time|Uhrzeit) \(/});
  }

  get generateVenueLimitSelects(): Locator {
    return this.generateForm.getByRole('combobox', {name: /^(Venue match limit|Hallenlimit) \(/});
  }

  generateTimeInput(index: number): Locator {
    return this.generateTimeInputs.nth(index);
  }

  // One time-only picker trigger per weekday row (aria-label set per locale).
  get generateTimePickerButtons(): Locator {
    return this.generateForm.getByRole('button', {name: /^Open time picker \(/});
  }

  generateTimePickerButton(index: number): Locator {
    return this.generateTimePickerButtons.nth(index);
  }

  get generateSubmitButton(): Locator {
    // ponytail: "Generate" matches two buttons (the submit and a future nav
    // breadcrumb) — scope to the generator form to disambiguate.
    return this.generateForm.getByRole('button', {name: 'Generate', exact: true});
  }

  get fromDateInput(): Locator {
    return this.generateForm.getByLabel('From', {exact: true});
  }

  get toDateInput(): Locator {
    return this.generateForm.getByLabel('To', {exact: true});
  }

  get fromDatePickerButton(): Locator {
    return this.generateForm.getByRole('button', {name: 'Open calendar for the From date'});
  }

  get toDatePickerButton(): Locator {
    return this.generateForm.getByRole('button', {name: 'Open calendar for the To date'});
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
    const lang = await this.page.locator('html')
      .getAttribute('lang');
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

  async generateProposedDates(rows: {
    weekday: number;
    time: string
  }[]): Promise<void> {
    // Fixed Monday-Sunday grid: weekday N maps to row index N-1.
    for (const row of rows) {
      await this.generateTimeInput(row.weekday - 1)
        .fill(row.time);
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
    return this.page.getByRole('link', {name: 'Export as calendar (.ics)'});
  }

  get clipboardStatus(): Locator {
    return this.page.locator('#clipboard-status');
  }

  // ---- Vote dots (replaces the removed home/away/own-team tally tables). ----
  voteDotCount(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('.vote-dot-count');
  }

  voteDots(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('.vote-dots .vote-dot');
  }

  // ---- Restored inline tallies, sort control and vote tables. ----

  // The two inline team tallies of a date row, in render order (home, away),
  // e.g. "Ostermundigen: 1 (1/0/0)".
  teamTallies(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('.team-tallies .team-tally');
  }

  teamTally(dateIndex: number, team: string): Locator {
    return this.teamTallies(dateIndex)
      .filter({hasText: `${team}:`});
  }

  get sortControl(): Locator {
    return this.page.getByRole('radiogroup', {name: 'Sort by'});
  }

  sortRadio(name: 'Date' | 'Availability'): Locator {
    return this.sortControl.getByRole('radio', {name});
  }

  async sortBy(name: 'Date' | 'Availability'): Promise<void> {
    // beer.css hides native radios; toggle via the visible label text.
    await this.sortControl.getByText(name, {exact: true})
      .click();
  }

  // Availability bands ("Full strength (2)") and ISO-week groups share `.week-head`.
  get groupHeads(): Locator {
    return this.proposedDateList.locator('.week-head');
  }

  // A vote table in its disclosure, matched by its summary title
  // ("Your team votes" / "Home team votes" / "Away team votes").
  votesDisclosure(title: string): Locator {
    return this.page.locator('.edit-votes details')
      .filter({has: this.page.locator('summary', {hasText: title})});
  }

  get ownTeamVotesDisclosure(): Locator {
    return this.page.locator('#own-team-votes');
  }

  async openVotesDisclosure(title: string): Promise<void> {
    await this.votesDisclosure(title)
      .locator('summary')
      .click();
  }

  homeCopyButton(): Locator {
    return this.page.locator('.invite span')
      .filter({has: this.homeInviteLink})
      .locator('button.copy-btn');
  }

  votableToggle(dateIndex: number): Locator {
    // ponytail: beer.css hides the native checkbox (opacity:0), so the
    // clickable/visible target is the `.action--votable` label.
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('label.action--votable');
  }

  async addProposedDate(dt: string): Promise<void> {
    const lang = await this.page.locator('html')
      .getAttribute('lang');
    await this.proposedDateTimeInput.fill(isoToLocaleTokens(lang, dt));
    await this.addProposedDateButton.click();
  }

  async toggleVotable(dateIndex: number): Promise<void> {
    // ponytail: beer.css hides native checkboxes; toggle via the label
    await this.votableToggle(dateIndex)
      .click();
  }

  votableCheckbox(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('input[type="checkbox"]');
  }

  confirmButton(dateIndex: number): Locator {
    // The accessible name carries the row's date ("Confirm date · Tu, Sep 1,
    // …"), so match on the control substring rather than the full name.
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('button', {name: 'Confirm date'});
  }

  deleteButton(dateIndex: number): Locator {
    // ponytail: the delete action is icon-only with an aria-label; the row also
    // carries a second "Delete" text button inside the confirm dialog, so target
    // the opener structurally instead of by accessible name.
    return this.proposedDateRows
      .nth(dateIndex)
      .locator('button[data-open-dialog]');
  }

  deleteDialog(dateIndex: number): Locator {
    return this.proposedDateRows
      .nth(dateIndex)
      .getByRole('dialog');
  }

  deleteConfirmButton(dateIndex: number): Locator {
    return this.deleteDialog(dateIndex)
      .getByRole('button', {name: 'Delete'});
  }

  deleteCancelButton(dateIndex: number): Locator {
    return this.deleteDialog(dateIndex)
      .getByRole('button', {name: 'Cancel'});
  }

  async deleteProposedDate(dateIndex: number): Promise<void> {
    await this.deleteButton(dateIndex)
      .click();
    await this.deleteConfirmButton(dateIndex)
      .click();
  }

  reopenButton(): Locator {
    return this.page.getByRole('button', {name: 'Reopen'});
  }

  reopenedCountNote(): Locator {
    return this.page.getByText(/Reopened/);
  }

  async confirmDate(dateIndex: number): Promise<void> {
    await this.confirmButton(dateIndex)
      .click();
  }

  async reopen(): Promise<void> {
    await this.reopenButton()
      .click();
  }

  async getOpponentTeamInviteHref(): Promise<string> {
    const captainHref = (await this.opponentCaptainInviteLink.getAttribute('href')) ?? '';
    const opponentPage = new OpponentPage(this.page);
    await opponentPage.goto(captainHref);
    return (await opponentPage.teamInviteLink.getAttribute('href')) ?? '';
  }
}
