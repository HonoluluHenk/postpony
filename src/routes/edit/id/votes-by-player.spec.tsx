import { describe, expect, it } from 'vitest';
import { getTranslation, type TranslationKeys } from '../../../locales';
import type { TeamDateResults } from './team-votes-view';
import { VotesByPlayer, type VotesByPlayerProps } from './votes-by-player';

const t = (key: TranslationKeys, params?: Record<string, string>): string =>
  getTranslation('en-US', key, params);

const ownTeamResults: TeamDateResults[] = [
  {
    dateId: 'pd-1',
    display: 'Tuesday, September 1, 2026 at 8:00 PM',
    start: '2026-09-01T20:00',
    votes: [
      { playerId: 'h1', playerName: 'Alice', vote: 'Yes', joined: true },
      { playerId: 'h2', playerName: 'Bob', vote: null, joined: false },
    ],
    voted: 1,
    total: 2,
    nonVoters: [{ playerId: 'h2', playerName: 'Bob', joined: false }],
  },
];
const opponentResults: TeamDateResults[] = [
  {
    dateId: 'pd-1',
    display: 'Tuesday, September 1, 2026 at 8:00 PM',
    start: '2026-09-01T20:00',
    votes: [{ playerId: 'a1', playerName: 'Olga', vote: 'No', joined: true }],
    voted: 1,
    total: 1,
    nonVoters: [],
  },
];

function baseProps(overrides: Partial<VotesByPlayerProps> = {}): VotesByPlayerProps {
  return {
    organizerTeam: 'home',
    homeTeam: 'Ostermundigen',
    guestTeam: 'Thun',
    ownTeamResults,
    opponentResults,
    locale: 'en-US',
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

describe('VotesByPlayer', () => {
  it('is one closed disclosure with a date-by-player table per team, own team first', () => {
    const html = renderToString(VotesByPlayer(baseProps()));

    expect(html).toMatch(
      /^<details id="votes-by-player" class="edit-section">\s*<summary><h2>Votes by player<\/h2><\/summary>/,
    );
    expect(html.indexOf('<h3 id="votes-by-player-own">Ostermundigen</h3>')).toBeLessThan(
      html.indexOf('<h3 id="votes-by-player-opponent">Thun</h3>'),
    );
    expect(html).toContain('<table aria-labelledby="votes-by-player-own">');
    expect(html).toContain('<table aria-labelledby="votes-by-player-opponent">');
  });

  it('names each vote in its cell and keeps non-voters and players who have not joined identifiable', () => {
    const html = renderToString(VotesByPlayer(baseProps()));

    expect(html).toContain(
      '<th scope="row"><span class="visually-hidden">Tuesday, September 1, 2026 at 8:00 PM</span>',
    );
    expect(html).toContain(
      '<span class="vote-dot vote-dot--yes" aria-hidden="true"></span><span class="visually-hidden">Yes</span>',
    );
    expect(html).toContain(
      '<span class="vote-dot vote-dot--none" aria-hidden="true"></span><span class="visually-hidden">No vote</span>',
    );
    expect(html).toContain(
      '<span class="vote-dot vote-dot--no" aria-hidden="true"></span><span class="visually-hidden">No</span>',
    );
    // Bob never voted anywhere: his column header says so; Alice's does not.
    expect(html).toMatch(
      /<th scope="col"><span class="votes-player">Bob <span class="votes-not-joined">\(not joined\)<\/span><\/span><\/th>/,
    );
    expect(html).toContain('<th scope="col"><span class="votes-player">Alice</span></th>');
  });

  it('names the teams by role when the team names are unknown, the guest team first when it organizes', () => {
    const html = renderToString(
      VotesByPlayer(
        baseProps({
          organizerTeam: 'away',
          homeTeam: '',
          guestTeam: '',
        }),
      ),
    );

    expect(html).toContain('<h3 id="votes-by-player-own">Away team</h3>');
    expect(html).toContain('<h3 id="votes-by-player-opponent">Home team</h3>');
  });

  it('leaves out a team without players and renders nothing without dates', () => {
    const html = renderToString(
      VotesByPlayer(
        baseProps({
          opponentResults: opponentResults.map((result) => ({
            ...result,
            votes: [],
          })),
        }),
      ),
    );

    expect(html).not.toContain('votes-by-player-opponent');
    expect(VotesByPlayer(baseProps({ ownTeamResults: [], opponentResults: [] }))).toBeNull();
  });

  // Spec review 4: a legend alone is no section.
  it('renders nothing when neither team has players', () => {
    const noVoters = (results: TeamDateResults[]): TeamDateResults[] =>
      results.map((result) => ({
        ...result,
        votes: [],
      }));

    expect(
      VotesByPlayer(
        baseProps({
          ownTeamResults: noVoters(ownTeamResults),
          opponentResults: noVoters(opponentResults),
        }),
      ),
    ).toBeNull();
  });
});
