import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export type VoteType = 'Yes' | 'No' | 'IfNecessary';

const VOTE_LABELS: Record<VoteType, string> = {
  Yes: 'Yes',
  No: 'No',
  IfNecessary: 'If necessary',
};

// The set-all buttons carry an aria-label that names the action ("Set all: Yes"),
// while the visible text stays the short vote label.
const SET_ALL_ARIA_LABELS: Record<VoteType, string> = {
  Yes: 'Set all: Yes',
  No: 'Set all: No',
  IfNecessary: 'Set all: If necessary',
};

export class JoinPage {
  constructor(private readonly page: Page) {}

  async goto(href: string): Promise<JoinPage> {
    await this.page.goto(href);
    return this;
  }

  // The page h1: the match ("Home vs Guest"); in the Confirmed view the confirmed date.
  get heading(): Locator {
    return this.page.getByRole('heading', { level: 1 });
  }

  /** The vote view's heading, whoever it names. */
  get voteHeading(): Locator {
    return this.page.getByRole('heading', { name: /^Availability of /, level: 2 });
  }

  voteHeadingOf(name: string): Locator {
    return this.page.getByRole('heading', {
      name: `Availability of ${name}`,
      level: 2,
      exact: true,
    });
  }

  get confirmedInfo(): Locator {
    return this.page.getByText('Voting is closed. This date has been locked in.');
  }

  // Under a name list the label says "Or enter your name"; with no names listed, "Your name".
  get playerNameInput(): Locator {
    return this.page.getByRole('textbox', { name: /^(Or enter your name|Your name)$/ });
  }

  get continueButton(): Locator {
    return this.page.getByRole('button', { name: 'Continue' });
  }

  get voteForm(): Locator {
    return this.page.getByRole('form', { name: 'Vote on proposed dates' });
  }

  get setAllControls(): Locator {
    return this.page.getByRole('group', { name: 'Set all', exact: true });
  }

  get spinner(): Locator {
    return this.page.locator('#global-spinner');
  }

  /** The small loading indicator while a Vote or "Set all" saves. */
  get savingIndicator(): Locator {
    return this.page.getByText(/^(Saving|Wird gespeichert)…$/);
  }

  get savedMessage(): Locator {
    return this.page.getByRole('status').filter({ hasText: 'Votes saved' });
  }

  get noDatesMessage(): Locator {
    return this.page.getByText('No dates have been proposed yet');
  }

  get exportCalendarLink(): Locator {
    return this.page.getByRole('link', { name: 'Export as calendar (.ics)' });
  }

  get switchPlayerLink(): Locator {
    return this.page.getByRole('link', { name: 'Not you? Vote as someone else' });
  }

  voteRadio(vote: VoteType): Locator {
    return this.page.getByRole('radio', { name: VOTE_LABELS[vote] });
  }

  voteGroup(dateIndex: number): Locator {
    return this.voteForm.locator('.vote-radio-group').nth(dateIndex);
  }

  /** A date's own Venue chip; a week that shares one quiet Venue has it at the week heading instead. */
  dateVenueChip(dateIndex: number): Locator {
    return this.voteGroup(dateIndex).getByRole('button', { name: /^\(\d+\) / });
  }

  voteSummarySection(): Locator {
    return this.page.getByRole('region', { name: 'Vote summary' });
  }

  voteSummaryTable(): Locator {
    return this.voteSummarySection().getByRole('table');
  }

  async identify(name: string): Promise<void> {
    await this.playerNameInput.fill(name);
    await this.continueButton.click();
  }

  /** Joins as a Player of the name list. beer.css hides the native radio: click its label text. */
  async pick(name: string): Promise<void> {
    await this.page
      .getByRole('group', { name: 'Select your name' })
      .getByText(name, { exact: true })
      .click();
    await this.continueButton.click();
  }

  async switchLanguage(locale: string): Promise<void> {
    await this.page.locator('#language-select').selectOption(locale);
    // The lang query is stripped by a server redirect, so wait on the settled <html lang>.
    await expect(this.page.locator('html')).toHaveAttribute('lang', locale);
  }

  async join(name: string): Promise<void> {
    await this.identify(name);
    await expect(this.voteHeading).toBeVisible();
    // The vote view is a page load of its own: a key pressed before main.js has run is lost.
    await this.page.waitForLoadState('domcontentloaded');
  }

  /**
   * The Participant id the vote view stores for this browser. Its inline script
   * runs after the swap that shows the view, so the value is awaited, not read once.
   */
  async storedPlayerId(sessionId: string, team: 'home' | 'away'): Promise<string> {
    const key = `postpony-player-${sessionId}-${team}`;
    let playerId = '';
    await expect
      .poll(async () => {
        playerId =
          (await this.page.evaluate((storageKey) => localStorage.getItem(storageKey), key)) ?? '';
        return playerId;
      })
      .not.toBe('');
    return playerId;
  }

  async castVote(dateIndex: number, vote: VoteType): Promise<void> {
    // ponytail: beer.css hides native radio inputs; toggle via label text. The
    // date groups are class-scoped so the "Set all" button group is skipped.
    // The client debounces a radio change by ~400ms before posting, so the swap
    // lands after Playwright's click wait window: await it here.
    await this.page.waitForLoadState('load');
    const group = this.voteForm.locator('.vote-radio-group').nth(dateIndex);
    // Re-selecting the current choice fires no change event, hence no save.
    if (await group.getByRole('radio', { name: VOTE_LABELS[vote] }).isChecked()) {
      return;
    }
    const saved = this.waitForVoteSave();
    await group.getByText(VOTE_LABELS[vote], { exact: true }).click();
    await saved;
  }

  async setAllVotes(vote: VoteType): Promise<void> {
    await this.page.waitForLoadState('load');
    const saved = this.waitForVoteSave();
    await this.setAllControls
      .getByRole('button', { name: SET_ALL_ARIA_LABELS[vote], exact: true })
      .click();
    await saved;
  }

  // The vote form saves with an HTMX swap of #vote-region, so there is no
  // navigation to wait on: wait for the vote POST response, then for htmx to
  // drop its request class, which it only does once the swap is applied.
  async waitForVoteSave(): Promise<void> {
    const response = this.page.waitForResponse(
      (resp) =>
        resp.request().method() === 'POST' && new URL(resp.url()).pathname.endsWith('/vote'),
    );
    await response;
    await this.page.waitForFunction(() => !document.querySelector('.htmx-request'));
  }
}
