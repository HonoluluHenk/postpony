import { describe, expect, it } from 'vitest';
import type { Player } from '../../../lib/models';
import { getTranslation, type TranslationKeys } from '../../../locales';
import { TeamSection, type TeamSectionProps } from './team-section';

const t = (key: TranslationKeys, params?: Record<string, string>): string =>
  getTranslation('en-US', key, params);

const homePlayerA: Player = { id: 'h1', name: 'Home A', teamId: 'home' };
const players: Player[] = [
  homePlayerA,
  { id: 'h2', name: 'Home B', teamId: 'home' },
  { id: 'a1', name: 'Away A', teamId: 'away' },
];

function baseProps(overrides: Partial<TeamSectionProps> = {}): TeamSectionProps {
  return {
    sessionId: 'session-1',
    organizerTeam: 'home',
    homeTeam: '',
    guestTeam: '',
    players,
    t,
    ...overrides,
  };
}

function renderToString(node: unknown): string {
  if (node === null || node === undefined) {
    return '';
  }
  return (
    node as {
      toString(): string;
    }
  ).toString();
}

describe('TeamSection component', () => {
  it('renders both rosters with their add forms, the own team first, named by role without team names', () => {
    const html = renderToString(TeamSection(baseProps()));

    expect(html).toContain('<div id="team-management">');
    expect(html.indexOf('<h3 id="home-players-heading">Home team</h3>')).toBeLessThan(
      html.indexOf('<h3 id="away-players-heading">Away team</h3>'),
    );
    // Each add form is named by its team's heading, so it is found by role.
    expect(html).toContain('aria-labelledby="home-players-heading"');
    expect(html).toContain('aria-labelledby="away-players-heading"');
    expect(html).toContain(
      '<ul id="home-player-list" class="player-list" aria-label="Home team"><li>Home A</li><li>Home B</li></ul>',
    );
    expect(html).toContain(
      '<ul id="away-player-list" class="player-list" aria-label="Away team"><li>Away A</li></ul>',
    );
    expect(html).toContain('hx-post="/edit/session-1/players"');
    expect(html).toContain('hx-target="#edit-grid"');
    expect(html).toContain('id="playerName"');
    expect(html).toContain('id="playerNameAway"');
  });

  it('names the rosters after the teams and puts the guest team first when it organizes', () => {
    const html = renderToString(
      TeamSection(
        baseProps({
          organizerTeam: 'away',
          homeTeam: 'Thun',
          guestTeam: 'Ostermundigen',
        }),
      ),
    );

    expect(html.indexOf('>Ostermundigen</h3>')).toBeLessThan(html.indexOf('>Thun</h3>'));
    expect(html).toContain('aria-label="Ostermundigen"');
  });

  it('turns off autofill on the valid home and away name inputs', () => {
    const html = renderToString(TeamSection(baseProps()));

    expect(html).toMatch(/id="playerName"[^>]*autocomplete="off"/);
    expect(html).toMatch(/id="playerNameAway"[^>]*autocomplete="off"/);
  });

  it("gives each form's submit button its own id, so htmx restores the focus after the swap", () => {
    const html = renderToString(TeamSection(baseProps()));

    expect(html).toMatch(/<button [^>]*id="playerName-submit"/);
    expect(html).toMatch(/<button [^>]*id="playerNameAway-submit"/);
  });

  it('keeps the invalid input and error text on the home field when the home form failed', () => {
    const html = renderToString(
      TeamSection(
        baseProps({
          playerName: 'x',
          teamId: 'home',
          error: 'Player name is required',
        }),
      ),
    );

    expect(html).toContain('class="field label border invalid"');
    expect(html).toContain('value="x"');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="playerName-error"');
    expect(html).toContain('id="playerName-error"');
    expect(html).toContain('>Player name is required</span>');
    expect(html).not.toContain('id="playerNameAway-error"');
    expect(html).toMatch(/id="playerName"[^>]*autocomplete="off"/);
  });

  it('keeps the invalid input on the away field when the away form failed', () => {
    const html = renderToString(
      TeamSection(
        baseProps({
          playerName: 'y',
          teamId: 'away',
          error: 'Player name is required',
        }),
      ),
    );

    expect(html).toContain('aria-describedby="playerNameAway-error"');
    expect(html).toContain('id="playerNameAway-error"');
    expect(html).toContain('value="y"');
    expect(html).not.toContain('id="playerName-error"');
    expect(html).toMatch(/id="playerNameAway"[^>]*autocomplete="off"/);
  });

  it('treats the home form as invalid when the failed team is unspecified', () => {
    const html = renderToString(
      TeamSection(
        baseProps({
          playerName: 'x',
          error: 'Player name is required',
        }),
      ),
    );

    expect(html).toContain('aria-describedby="playerName-error"');
    expect(html).toContain('id="playerName-error"');
    expect(html).not.toContain('id="playerNameAway-error"');
  });
});
