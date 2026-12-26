import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate, aVote } from '../../../lib/__test-utils__/builders';
import { seedSession } from './__test-utils__/edit-app';
import { buildTeamVotesView } from './team-votes-view';

describe('buildTeamVotesView', () => {
  test("returns the organizer team's per-date results with a localized display", () => {
    const session = seedSession({
      organizerTeam: 'home',
      players: [
        aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' }),
        aPlayer({ id: 'p2', name: 'SitsOut', teamId: 'home' }),
        aPlayer({ id: 'a1', name: 'Away', teamId: 'away' }),
      ],
      proposedDates: [aProposedDate({ id: 'pd-1' })],
      votes: [aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' })],
    });

    const view = buildTeamVotesView(session, 'en-US');

    expect(view.ownTeamResults).toHaveLength(1);
    expect(view.ownTeamResults[0]).toMatchObject({
      dateId: 'pd-1',
      display: expect.stringContaining('2025'),
      voted: 1,
      total: 2,
      votes: [
        { playerId: 'p2', playerName: 'SitsOut', vote: null },
        { playerId: 'p1', playerName: 'Voter', vote: 'Yes' },
      ],
      nonVoters: [{ playerId: 'p2', playerName: 'SitsOut', joined: false }],
    });
  });

  test('uses the organizer team even when it is the away side', () => {
    const session = seedSession({
      organizerTeam: 'away',
      players: [
        aPlayer({ id: 'h1', name: 'Home', teamId: 'home' }),
        aPlayer({ id: 'a1', name: 'AwayPlayer', teamId: 'away' }),
      ],
      proposedDates: [aProposedDate({ id: 'pd-1' })],
      votes: [aVote({ proposedDateId: 'pd-1', participantId: 'a1', type: 'No' })],
    });

    const view = buildTeamVotesView(session, 'en-US');

    expect(view.ownTeamResults[0]).toMatchObject({
      voted: 1,
      total: 1,
      votes: [{ playerId: 'a1', playerName: 'AwayPlayer', vote: 'No' }],
    });
  });

  test('returns no dates when the organizer team has no proposed dates', () => {
    const session = seedSession({
      organizerTeam: 'home',
      players: [aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' })],
    });

    const view = buildTeamVotesView(session, 'en-US');

    expect(view.ownTeamResults).toEqual([]);
  });
});
