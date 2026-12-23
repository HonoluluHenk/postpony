import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';
import { SCHEDULE_CHIP } from './schedule-chip';

export class OpponentPage {
  constructor(private readonly page: Page) {}

  async goto(href: string): Promise<OpponentPage> {
    await this.page.goto(href);
    return this;
  }

  // The global HTMX spinner shows while a toggle's round-trip is in flight;
  // waiting for it to hide guarantees the re-render has settled before the next
  // toggle/assertion, so rapid votable/accepted toggles don't race.
  get spinner(): Locator {
    return this.page.locator('#global-spinner');
  }

  // The layout h1 shows the opponent team name as the headline.
  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  get roster(): Locator {
    return this.page.getByRole('list', { name: 'Your team roster' });
  }

  // The own team's join link with the player token: in the roster section while
  // voting, under "Sharing links" once confirmed.
  get teamInviteLink(): Locator {
    return this.page.getByRole('link', { name: /^My team invitation link/ });
  }

  // Named "Copy to clipboard" while voting, "Copy to clipboard · <link>" once confirmed.
  get teamInviteCopyButton(): Locator {
    return this.page.getByRole('button', { name: /^Copy to clipboard/ });
  }

  // Confirmed: one player's line in the head's list of the team's votes on the confirmed date.
  teamVote(teamName: string, playerName: string): Locator {
    return this.page
      .getByRole('list', { name: `Votes team ${teamName}` })
      .getByRole('listitem')
      .filter({ hasText: playerName });
  }

  get status(): Locator {
    return this.page.getByText(/^Status: /);
  }

  // Confirmed only: the page's one filled button.
  get exportCalendarLink(): Locator {
    return this.page.getByRole('link', { name: 'Export as calendar (.ics)' });
  }

  get playerItems(): Locator {
    return this.roster.locator('li');
  }

  playerItem(name: string): Locator {
    return this.playerItems.filter({ hasText: name });
  }

  get playerNameInput(): Locator {
    return this.page.getByLabel('New player name');
  }

  get addPlayerButton(): Locator {
    return this.page.getByRole('button', { name: 'Add player' });
  }

  async addPlayer(name: string): Promise<void> {
    await this.playerNameInput.fill(name);
    await this.addPlayerButton.click();
  }

  async removePlayer(name: string): Promise<void> {
    await this.playerItem(name)
      .getByRole('button', { name: `Remove ${name}` })
      .click();
  }

  get dateRows(): Locator {
    return this.page.locator('#opponent-dates .date-row');
  }

  // beer.css hides the native checkbox; toggle via the visible label (the
  // `.action--opponent-votable` / `.action--accepted` hooks scope each toggle).
  // The accessible names carry the row's date, so match them by their prefix.
  opponentVotableToggle(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).locator('label.action--opponent-votable');
  }

  acceptedToggle(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).locator('label.action--accepted');
  }

  opponentVotableCheckbox(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).getByRole('checkbox', { name: /Your team may vote on/ });
  }

  acceptedCheckbox(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).getByRole('checkbox', { name: /^Accepted: / });
  }

  async toggleOpponentVotable(dateIndex: number): Promise<void> {
    await this.opponentVotableToggle(dateIndex).click();
    await expect(this.spinner).toBeHidden();
  }

  async toggleAccepted(dateIndex: number): Promise<void> {
    await this.acceptedToggle(dateIndex).click();
    await expect(this.spinner).toBeHidden();
  }

  teamTally(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).locator('.team-tally');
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
    await expect(this.spinner).toBeHidden();
  }

  // Availability bands ("Reduced strength (2)") and ISO-week groups share `.week-head`.
  get groupHeads(): Locator {
    return this.page.locator('#opponent-dates .week-head');
  }

  dateCell(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).locator('.date-cell');
  }

  // Both teams' schedule result: a chip that opens a popup naming both teams.
  scheduleChip(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).getByRole('button', { name: SCHEDULE_CHIP });
  }

  /** The matches in a chip's open popup; none while it is closed. */
  popupMatches(dateIndex: number): Locator {
    return this.dateRows.nth(dateIndex).getByRole('listitem').filter({ hasText: ' vs ' });
  }

  // The collapsible role instructions block on the opponent page.
  get workflowInstructions(): Locator {
    return this.page.locator('#opponent-workflow');
  }

  // The opponent side's cached clash snapshot might be stale (a player or a
  // player job upstream changed); refreshes it.
  get refreshButton(): Locator {
    return this.page.getByRole('button', { name: 'Refresh schedule check' });
  }

  get announcement(): Locator {
    return this.page.locator('#clipboard-status');
  }

  async refreshClashes(): Promise<void> {
    await this.refreshButton.click();
    await expect(this.spinner).toBeHidden();
  }
}
