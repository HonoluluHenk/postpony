import { describe, expect, expectTypeOf, test } from 'vitest';
import { Temporal } from '@js-temporal/polyfill';
import { aPlayer, aProposedDate, aSession, aVote } from './__test-utils__/builders';
import { ConfirmedLockError, InternalError } from './errors';
import {
  DEFAULT_CLUB_ID,
  DEFAULT_MATCH_FORMAT,
  type Postponement,
  type ProposedDate,
  type Vote,
} from './models';
import {
  type AvailabilityGroup,
  type AvailabilityGroupKind,
  type CreatePostponementInput,
  canChangeDatesAndPlayers,
  canCreateProposedDates,
  confirmedDate,
  derivePostponementName,
  isPlayerNameTaken,
  joinPageUrl,
  opponentTeam,
  playerNameKey,
  PostponementRules,
  sortedProposedDates,
  teamName,
  teamRoster,
  withUniquePlayerNames,
} from './postponement';

/**
 * Deterministic PostponementRules for assertions: overrides the `newId` and `now` seams so ids
 * and timestamps are predictable in tests.
 */
const CREATED_AT = Temporal.Instant.from('2025-01-01T00:00:00Z');

class FakePostponementRules extends PostponementRules {
  private n = 0;

  override newId(): string {
    return `id-${++this.n}`;
  }
}

function successfulProposal(
  session: Postponement,
  start: string,
): NonNullable<ReturnType<PostponementRules['proposeDate']>> {
  const result = new FakePostponementRules().proposeDate(session, start, 'organizer');
  if (result === undefined) {
    throw new Error('Expected date proposal to succeed');
  }
  return result;
}

describe('postponement', () => {
  describe('derivePostponementName', () => {
    test('formats "Home gegen Guest – date time" in de-CH locale tokens', () => {
      expect(derivePostponementName('Thun', 'Ostermundigen', '2026-08-29T16:00', 'de-CH')).toBe(
        'Thun gegen Ostermundigen – 29.08.2026 16:00',
      );
    });

    test('formats "Home vs Guest – date time" in en-US locale tokens', () => {
      expect(derivePostponementName('Thun', 'Ostermundigen', '2026-08-29T16:00', 'en-US')).toBe(
        'Thun vs Ostermundigen – 08/29/2026 04:00 pm',
      );
    });

    test('omits the date part when the original match datetime is unknown', () => {
      expect(derivePostponementName('Thun', 'Ostermundigen', undefined, 'de-CH')).toBe(
        'Thun gegen Ostermundigen',
      );
    });
  });

  describe('sortedProposedDates', () => {
    test('orders dates by start date/time ascending regardless of stored order', () => {
      const dates = [
        aProposedDate({ id: 'pd-later', dateTimeRange: { start: '2026-09-12T18:00' } }),
        aProposedDate({ id: 'pd-earlier', dateTimeRange: { start: '2026-09-05T18:00' } }),
      ];

      expect(sortedProposedDates(dates).map((pd) => pd.id)).toEqual(['pd-earlier', 'pd-later']);
    });

    test('breaks ties on the same start date/time by id asc', () => {
      const dates = [
        aProposedDate({ id: 'pd-b', dateTimeRange: { start: '2026-09-05T18:00' } }),
        aProposedDate({ id: 'pd-a', dateTimeRange: { start: '2026-09-05T18:00' } }),
      ];

      expect(sortedProposedDates(dates).map((pd) => pd.id)).toEqual(['pd-a', 'pd-b']);
    });

    test('returns a sorted copy and leaves the input untouched', () => {
      const dates = [
        aProposedDate({ id: 'pd-later', dateTimeRange: { start: '2026-09-12T18:00' } }),
        aProposedDate({ id: 'pd-earlier', dateTimeRange: { start: '2026-09-05T18:00' } }),
      ];

      sortedProposedDates(dates);

      expect(dates.map((pd) => pd.id)).toEqual(['pd-later', 'pd-earlier']);
    });
  });

  describe('opponentTeam', () => {
    test.each([
      ['home', 'away'],
      ['away', 'home'],
    ] as const)('is %s → %s', (organizerTeam, expected) => {
      expect(opponentTeam({ organizerTeam })).toBe(expected);
    });
  });

  describe('joinPageUrl', () => {
    const session = { id: 'sess-1', homePlayerPassword: 'home-pw', awayPlayerPassword: 'away pw' };

    test("leads to the home side's join page with its Player Password", () => {
      expect(joinPageUrl('https://example.test', session, 'home')).toBe(
        'https://example.test/join/sess-1/home?token=home-pw',
      );
    });

    test("URL-encodes the away side's Player Password", () => {
      expect(joinPageUrl('https://example.test', session, 'away')).toBe(
        'https://example.test/join/sess-1/away?token=away%20pw',
      );
    });
  });

  describe('confirmedDate', () => {
    const dates = [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })];

    test('is the confirmed Proposed Date while Confirmed', () => {
      expect(
        confirmedDate({
          status: 'Confirmed',
          confirmedProposedDateId: 'pd-2',
          proposedDates: dates,
        }),
      ).toBe(dates[1]);
    });

    test('is undefined after a reopen, although the id stays as history', () => {
      expect(
        confirmedDate({ status: 'Voting', confirmedProposedDateId: 'pd-2', proposedDates: dates }),
      ).toBeUndefined();
    });

    test('is undefined when the confirmed Proposed Date is gone', () => {
      expect(
        confirmedDate({
          status: 'Confirmed',
          confirmedProposedDateId: 'deleted',
          proposedDates: dates,
        }),
      ).toBeUndefined();
    });
  });

  describe('teamName', () => {
    const t = (key: 'home_team' | 'away_team'): string => key;

    test('is the stored club name', () => {
      expect(teamName({ homeTeam: 'Thun', guestTeam: 'Köniz' }, 'away', t)).toBe('Köniz');
    });

    test('falls back to the role without a stored name', () => {
      expect(teamName({ homeTeam: '', guestTeam: '' }, 'home', t)).toBe('home_team');
    });
  });

  describe('playerNameKey', () => {
    test('ignores letter case and surrounding spaces', () => {
      expect(playerNameKey('  ÄGIDIUS Meier ')).toBe(playerNameKey('ägidius meier'));
    });
  });

  describe('isPlayerNameTaken', () => {
    const session = aSession({ players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })] });

    test.each(['Anna Meier', 'anna meier', ' ANNA MEIER '])('finds "%s" on the team', (name) => {
      expect(isPlayerNameTaken(session, 'home', name)).toBe(true);
    });

    test('leaves another name free', () => {
      expect(isPlayerNameTaken(session, 'home', 'Anna')).toBe(false);
    });

    test('leaves the name free on the other team', () => {
      expect(isPlayerNameTaken(session, 'away', 'Anna Meier')).toBe(false);
    });
  });

  describe('withUniquePlayerNames', () => {
    test('keeps every Player and suffixes a repeated name', () => {
      const players = ['Anna', 'Anna', 'anna '].map((name, index) =>
        aPlayer({ id: `p-${index}`, name }),
      );

      expect(withUniquePlayerNames(players)).toEqual([
        aPlayer({ id: 'p-0', name: 'Anna' }),
        aPlayer({ id: 'p-1', name: 'Anna (2)' }),
        aPlayer({ id: 'p-2', name: 'anna (3)' }),
      ]);
    });

    test('skips a suffix that a later Player already carries', () => {
      const players = ['Anna', 'anna', 'Anna (2)'].map((name) => aPlayer({ name }));

      expect(withUniquePlayerNames(players)).toMatchObject([
        { name: 'Anna' },
        { name: 'anna (3)' },
        { name: 'Anna (2)' },
      ]);
    });

    test('lets both teams hold the same name', () => {
      const players = [
        aPlayer({ name: 'Luca', teamId: 'home' }),
        aPlayer({ name: 'Luca', teamId: 'away' }),
      ];

      expect(withUniquePlayerNames(players)).toEqual(players);
    });
  });

  describe('teamRoster', () => {
    function rosterNames(names: readonly string[]): string[] {
      const session = aSession({ players: names.map((name) => aPlayer({ name })) });
      return teamRoster(session, 'home').map((p) => p.name);
    }

    test('ignores letter case and sorts an umlaut with its base letter', () => {
      expect(rosterNames(['Zoe', 'Ägidius', 'bea'])).toEqual(['Ägidius', 'bea', 'Zoe']);
    });

    test('sorts digits by value', () => {
      expect(rosterNames(['Anna (10)', 'Anna (2)', 'Anna'])).toEqual([
        'Anna',
        'Anna (2)',
        'Anna (10)',
      ]);
    });

    test("lists only the team's Players and leaves the stored order untouched", () => {
      const session = aSession({
        players: [
          aPlayer({ id: 'h2', name: 'Carla', teamId: 'home' }),
          aPlayer({ id: 'a1', name: 'Bruno', teamId: 'away' }),
          aPlayer({ id: 'h1', name: 'Anna', teamId: 'home' }),
        ],
      });

      expect(teamRoster(session, 'home')).toMatchObject([{ id: 'h1' }, { id: 'h2' }]);
      expect(session.players.map((p) => p.id)).toEqual(['h2', 'a1', 'h1']);
    });
  });

  describe('canCreateProposedDates', () => {
    test.each([
      ['Draft', true],
      ['Voting', true],
      ['Confirmed', false],
    ] as const)('allows date creation for %s: %s', (status, expected) => {
      expect(canCreateProposedDates(status)).toBe(expected);
    });
  });

  describe('canChangeDatesAndPlayers', () => {
    test.each([
      ['Draft', true],
      ['Voting', true],
      ['Confirmed', false],
    ] as const)(
      'allows adding players and hiding/deleting dates for %s: %s',
      (status, expected) => {
        expect(canChangeDatesAndPlayers(status)).toBe(expected);
      },
    );
  });

  // A Confirmed Postponement is locked until a reopen; the domain enforces it so no caller can forget the guard.
  describe('Confirmed lock', () => {
    const confirmed = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-1',
      players: [aPlayer({ id: 'p-1', teamId: 'away' })],
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
      ],
    });
    const rules = new FakePostponementRules();

    test.each([
      ['addPlayer', (): unknown => rules.addPlayer(confirmed, 'Alice')],
      ['removePlayer', (): unknown => rules.removePlayer(confirmed, 'p-1')],
      ['setVotable', (): unknown => rules.setVotable(confirmed, 'pd-1', false)],
      ['setOpponentVotable', (): unknown => rules.setOpponentVotable(confirmed, 'pd-1', false)],
      ['setAccepted', (): unknown => rules.setAccepted(confirmed, 'pd-1', false)],
      ['deleteProposedDate', (): unknown => rules.deleteProposedDate(confirmed, 'pd-1')],
    ])('%s throws on a Confirmed Postponement', (_name, change) => {
      expect(change).toThrow(ConfirmedLockError);
    });

    test('ConfirmedLockError is a 409', () => {
      expect(new ConfirmedLockError().status).toBe(409);
    });
  });

  describe('addPlayer', () => {
    test('defaults to home team', () => {
      const before = aSession();
      const { session, player } = new FakePostponementRules().addPlayer(before, 'Alice');

      expect(player).toEqual({ id: 'id-1', name: 'Alice', teamId: 'home' });
      expect(session.players).toEqual([player]);
    });

    test('adds an away-team player when specified', () => {
      const before = aSession();
      const { session, player } = new FakePostponementRules().addPlayer(before, 'Bob', 'away');

      expect(player).toEqual({ id: 'id-1', name: 'Bob', teamId: 'away' });
      expect(session.players).toEqual([player]);
    });

    test('throws when the team already holds the name, naming the Postponement, team and name', () => {
      const before = aSession({
        id: 'abc123',
        players: [aPlayer({ name: 'Alice', teamId: 'away' })],
      });
      const add = (): unknown => new FakePostponementRules().addPlayer(before, 'alice', 'away');

      expect(add).toThrow(InternalError);
      expect(add).toThrow('Postponement abc123: cannot add Player "alice" to team away');
    });

    test('adds a name that only the other team holds', () => {
      const before = aSession({ players: [aPlayer({ name: 'Luca', teamId: 'home' })] });

      const { session } = new FakePostponementRules().addPlayer(before, 'Luca', 'away');

      expect(session.players).toMatchObject([
        { name: 'Luca', teamId: 'home' },
        { name: 'Luca', teamId: 'away' },
      ]);
    });

    test('does not mutate the input session', () => {
      const before = aSession();
      new FakePostponementRules().addPlayer(before, 'Alice');

      expect(before.players).toHaveLength(0);
    });
  });

  describe('removePlayer', () => {
    test('removes the player and cascade-deletes their votes', () => {
      const before = aSession({
        players: [
          aPlayer({ id: 'keep', name: 'Keep', teamId: 'home' }),
          aPlayer({ id: 'drop', name: 'Drop', teamId: 'home' }),
        ],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'drop', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'keep', type: 'No' }),
        ],
      });

      const updated = new FakePostponementRules().removePlayer(before, 'drop');

      expect(updated.players.map((p) => p.id)).toEqual(['keep']);
      expect(updated.votes).toMatchObject([{ participantId: 'keep' }]);
    });

    test('is a no-op for an unknown player id', () => {
      const before = aSession({ players: [aPlayer({ id: 'p1' })] });

      const updated = new FakePostponementRules().removePlayer(before, 'ghost');

      expect(updated).toBe(before);
    });

    test('does not mutate the input session', () => {
      const before = aSession({
        players: [aPlayer({ id: 'p1' })],
        votes: [aVote({ participantId: 'p1' })],
      });

      new FakePostponementRules().removePlayer(before, 'p1');

      expect(before.players).toHaveLength(1);
      expect(before.votes).toHaveLength(1);
    });
  });

  describe('registerParticipant', () => {
    test('creates a new player for the team', () => {
      const { session, player } = new FakePostponementRules().registerParticipant(
        aSession(),
        'away',
        { name: 'Alice' },
      );

      expect(player?.teamId).toBe('away');
      expect(session.players).toMatchObject([{ id: 'id-1', name: 'Alice', teamId: 'away' }]);
    });

    test('matches an existing player by name case-insensitively without duplicating', () => {
      const before = aSession({
        players: [aPlayer({ id: 'away-1', name: 'Bob', teamId: 'away' })],
      });

      const { session, player } = new FakePostponementRules().registerParticipant(before, 'away', {
        name: 'bob',
      });

      expect(player).toBe(before.players[0]);
      expect(session.players).toMatchObject([{ id: 'away-1', name: 'Bob', teamId: 'away' }]);
    });

    test('matches a stored name that carries surrounding spaces', () => {
      const before = aSession({
        players: [aPlayer({ id: 'away-1', name: 'Bob ', teamId: 'away' })],
      });

      const { player } = new FakePostponementRules().registerParticipant(before, 'away', {
        name: ' bob',
      });

      expect(player).toBe(before.players[0]);
    });

    test('matches an existing player by id', () => {
      const before = aSession({
        players: [aPlayer({ id: 'home-1', name: 'Carol', teamId: 'home' })],
      });

      const { player } = new FakePostponementRules().registerParticipant(before, 'home', {
        playerId: 'home-1',
      });

      expect(player).toBe(before.players[0]);
    });

    test('returns no player when neither a name nor a selection is given', () => {
      const { player } = new FakePostponementRules().registerParticipant(aSession(), 'home', {});

      expect(player).toBeUndefined();
    });

    test('returns no player when the selected id is on another team', () => {
      const before = aSession({ players: [aPlayer({ id: 'home-1', teamId: 'home' })] });

      const { player } = new FakePostponementRules().registerParticipant(before, 'away', {
        playerId: 'home-1',
      });

      expect(player).toBeUndefined();
    });
  });

  describe('proposeDate', () => {
    test('adds a proposed date with matching start and end, votable by default', () => {
      const { session, proposedDate } = successfulProposal(aSession(), '2025-09-01T20:00');

      expect(proposedDate.dateTimeRange.start).toBe(proposedDate.dateTimeRange.end);
      expect(proposedDate.proposerId).toBe('organizer');
      expect(proposedDate.votable).toBe(true);
      expect(session.status).toBe('Voting');
      expect(session.proposedDates).toEqual([proposedDate]);
    });

    test('moves a Draft session to Voting on the first add', () => {
      const { session } = successfulProposal(aSession({ status: 'Draft' }), '2025-09-01T20:00');

      expect(session.status).toBe('Voting');
    });

    test('keeps Voting on later adds', () => {
      const before = aSession({
        status: 'Voting',
        proposedDates: [aProposedDate()],
      });

      const { session, proposedDate } = successfulProposal(before, '2025-09-02T20:00');

      expect(session.status).toBe('Voting');
      expect(session.proposedDates).toEqual([before.proposedDates[0], proposedDate]);
    });

    test('does not create a Proposed Date while Confirmed', () => {
      const confirmedDate = aProposedDate({ id: 'confirmed-date' });
      const before = aSession({
        status: 'Confirmed',
        confirmedProposedDateId: confirmedDate.id,
        proposedDates: [confirmedDate],
      });

      const result = new FakePostponementRules().proposeDate(
        before,
        '2025-09-02T20:00',
        'organizer',
      );

      expect(result).toBeUndefined();
      expect(before).toMatchObject({
        status: 'Confirmed',
        confirmedProposedDateId: 'confirmed-date',
        proposedDates: [confirmedDate],
      });
    });
  });

  describe('castVote', () => {
    test('records a new vote', () => {
      const before = aSession({ proposedDates: [aProposedDate()] });

      const session = new FakePostponementRules().castVote(
        before,
        'proposed-date-1',
        'player-1',
        'Yes',
      );

      expect(session.votes).toMatchObject([
        { id: 'id-1', proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
      ]);
    });

    test('updates an existing vote instead of duplicating it', () => {
      const before = aSession({
        votes: [
          aVote({ proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' }),
        ],
      });

      const session = new FakePostponementRules().castVote(
        before,
        'proposed-date-1',
        'player-1',
        'No',
      );

      expect(session.votes).toMatchObject([
        { id: 'vote-1', proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'No' },
      ]);
    });

    test('updates one vote while leaving other participants untouched', () => {
      const before = aSession({
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'a', type: 'Yes' }),
          aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'b', type: 'Yes' }),
        ],
      });

      const session = new FakePostponementRules().castVote(before, 'pd-1', 'a', 'No');

      expect(session.votes).toMatchObject([
        { id: 'v1', proposedDateId: 'pd-1', participantId: 'a', type: 'No' },
        { id: 'v2', proposedDateId: 'pd-1', participantId: 'b', type: 'Yes' },
      ]);
    });

    test('does not mutate the input session votes', () => {
      const before = aSession({
        votes: [
          aVote({ proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' }),
        ],
      });

      new FakePostponementRules().castVote(before, 'proposed-date-1', 'player-1', 'No');

      expect(before.votes[0]?.type).toBe('Yes');
    });
  });

  describe('applyVotes', () => {
    test('casts a new vote for each submitted votable date and reports changed', () => {
      const before = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
      });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [
          { dateId: 'pd-1', value: 'Yes' },
          { dateId: 'pd-2', value: 'No' },
        ],
        'home',
      );

      expect(changed).toBe(true);
      expect(session.votes).toMatchObject([
        { proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' },
        { proposedDateId: 'pd-2', participantId: 'player-1', type: 'No' },
      ]);
    });

    test('updates an existing vote instead of duplicating it', () => {
      const before = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' }),
        ],
      });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'pd-1', value: 'No' }],
        'home',
      );

      expect(changed).toBe(true);
      expect(session.votes).toMatchObject([
        { id: 'v1', proposedDateId: 'pd-1', participantId: 'player-1', type: 'No' },
      ]);
    });

    test('rejects a vote for a non-votable date', () => {
      const before = aSession({ proposedDates: [aProposedDate({ id: 'closed', votable: false })] });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'closed', value: 'Yes' }],
        'home',
      );

      expect(changed).toBe(false);
      expect(session.votes).toHaveLength(0);
    });

    test('rejects an out-of-domain value', () => {
      const before = aSession({ proposedDates: [aProposedDate({ id: 'pd-1' })] });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'pd-1', value: 'Maybe' }],
        'home',
      );

      expect(changed).toBe(false);
      expect(session.votes).toHaveLength(0);
    });

    test('reports changed when a valid submission re-casts the same value', () => {
      const before = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' }),
        ],
      });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'pd-1', value: 'Yes' }],
        'home',
      );

      expect(changed).toBe(true);
      expect(session.votes).toHaveLength(1);
    });

    test('reports unchanged when no submission survives the filters', () => {
      const before = aSession({
        proposedDates: [
          aProposedDate({ id: 'open' }),
          aProposedDate({ id: 'closed', votable: false }),
        ],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'open', participantId: 'player-1', type: 'Yes' }),
        ],
      });

      const { session, changed } = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [
          { dateId: 'closed', value: 'No' },
          { dateId: 'open', value: 'Maybe' },
        ],
        'home',
      );

      expect(changed).toBe(false);
      expect(session.votes).toMatchObject([{ id: 'v1', type: 'Yes' }]);
    });

    test('does not mutate the input session', () => {
      const before = aSession({ proposedDates: [aProposedDate({ id: 'pd-1' })] });

      new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'pd-1', value: 'Yes' }],
        'home',
      );

      expect(before.votes).toHaveLength(0);
    });

    test('rejects an opponent-non-votable date for the opponent team but not for the organizer team', () => {
      const before = aSession({
        proposedDates: [
          aProposedDate({ id: 'open' }),
          aProposedDate({ id: 'opponent-off', opponentVotable: false }),
        ],
      });

      const opponent = new FakePostponementRules().applyVotes(
        before,
        'away-1',
        [
          { dateId: 'open', value: 'Yes' },
          { dateId: 'opponent-off', value: 'Yes' },
        ],
        'away',
      );

      expect(opponent.session.votes).toMatchObject([
        { proposedDateId: 'open', participantId: 'away-1' },
      ]);

      const own = new FakePostponementRules().applyVotes(
        before,
        'player-1',
        [{ dateId: 'opponent-off', value: 'Yes' }],
        'home',
      );

      expect(own.session.votes).toMatchObject([
        { proposedDateId: 'opponent-off', participantId: 'player-1' },
      ]);
    });
  });

  describe('tallyFor', () => {
    const date = aProposedDate({ id: 'pd-1' });

    test('aggregates votes per proposed date', () => {
      const session = aSession({
        proposedDates: [date],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'a', type: 'Yes' }),
          aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'b', type: 'Yes' }),
          aVote({ id: 'v3', proposedDateId: 'pd-1', participantId: 'c', type: 'No' }),
          aVote({ id: 'v4', proposedDateId: 'pd-1', participantId: 'd', type: 'IfNecessary' }),
        ],
      });

      expect(new FakePostponementRules().tallyFor(session, date)).toEqual({
        yes: 2,
        no: 1,
        ifNecessary: 1,
      });
    });

    test('filters votes by home team', () => {
      const session = aSession({
        players: [
          aPlayer({ id: 'home-1', teamId: 'home' }),
          aPlayer({ id: 'away-1', teamId: 'away' }),
        ],
        proposedDates: [date],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'home-1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'away-1', type: 'No' }),
        ],
      });

      expect(new FakePostponementRules().tallyFor(session, date, 'home')).toEqual({
        yes: 1,
        no: 0,
        ifNecessary: 0,
      });
    });

    test('filters votes by away team', () => {
      const session = aSession({
        players: [
          aPlayer({ id: 'home-1', teamId: 'home' }),
          aPlayer({ id: 'away-1', teamId: 'away' }),
        ],
        proposedDates: [date],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'home-1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'away-1', type: 'No' }),
        ],
      });

      expect(new FakePostponementRules().tallyFor(session, date, 'away')).toEqual({
        yes: 0,
        no: 1,
        ifNecessary: 0,
      });
    });

    test('returns all votes when no team filter is passed', () => {
      const session = aSession({
        players: [
          aPlayer({ id: 'home-1', teamId: 'home' }),
          aPlayer({ id: 'away-1', teamId: 'away' }),
        ],
        proposedDates: [date],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'home-1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'away-1', type: 'No' }),
        ],
      });

      expect(new FakePostponementRules().tallyFor(session, date)).toEqual({
        yes: 1,
        no: 1,
        ifNecessary: 0,
      });
    });

    test('counts nothing on a date nobody voted on', () => {
      const session = aSession({
        proposedDates: [date, aProposedDate({ id: 'pd-2' })],
        votes: [aVote({ proposedDateId: 'pd-2', type: 'Yes' })],
      });

      expect(new FakePostponementRules().tallyFor(session, date)).toEqual({
        yes: 0,
        no: 0,
        ifNecessary: 0,
      });
    });
  });

  describe('setVotable', () => {
    test('opens a proposed date for voting', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
      });

      const updated = new FakePostponementRules().setVotable(session, 'pd-1', true);

      expect(updated.proposedDates[0]?.votable).toBe(true);
    });

    test('closes a proposed date for voting', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });

      const updated = new FakePostponementRules().setVotable(session, 'pd-1', false);

      expect(updated.proposedDates[0]?.votable).toBe(false);
    });

    test('does not mutate the input session', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
      });

      new FakePostponementRules().setVotable(session, 'pd-1', true);

      expect(session.proposedDates[0]?.votable).toBe(false);
    });
  });

  describe('setOpponentVotable', () => {
    test('turns the opponent team votable off', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true })],
      });

      const updated = new FakePostponementRules().setOpponentVotable(session, 'pd-1', false);

      expect(updated.proposedDates[0]?.opponentVotable).toBe(false);
    });

    test('turns the opponent team votable back on', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false })],
      });

      const updated = new FakePostponementRules().setOpponentVotable(session, 'pd-1', true);

      expect(updated.proposedDates[0]?.opponentVotable).toBe(true);
    });

    test('is a no-op for a non-votable date, leaving the session unchanged', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false, opponentVotable: true })],
      });

      const updated = new FakePostponementRules().setOpponentVotable(session, 'pd-1', false);

      expect(updated).toBe(session);
      expect(updated.proposedDates[0]?.opponentVotable).toBe(true);
    });
  });

  describe('setAccepted', () => {
    test('marks a date accepted', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', accepted: false })],
      });

      const updated = new FakePostponementRules().setAccepted(session, 'pd-1', true);

      expect(updated.proposedDates[0]?.accepted).toBe(true);
    });

    test('un-marks a date accepted', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', accepted: true })],
      });

      const updated = new FakePostponementRules().setAccepted(session, 'pd-1', false);

      expect(updated.proposedDates[0]?.accepted).toBe(false);
    });

    test('does not mutate the input session', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1', accepted: false })],
      });

      new FakePostponementRules().setAccepted(session, 'pd-1', true);

      expect(session.proposedDates[0]?.accepted).toBe(false);
    });
  });

  describe('votableDates', () => {
    test('returns only the votable dates, in date order', () => {
      const session = aSession({
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true }),
          aProposedDate({ id: 'pd-2', votable: false }),
          aProposedDate({ id: 'pd-3', votable: true }),
        ],
      });

      expect(new FakePostponementRules().votableDates(session).map((pd) => pd.id)).toEqual([
        'pd-1',
        'pd-3',
      ]);
    });

    test('sorts the votable dates by start date/time, ignoring closed ones', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-later', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({
            id: 'pd-earlier',
            votable: false,
            dateTimeRange: { start: '2026-09-01T18:00' },
          }),
          aProposedDate({ id: 'pd-mid', dateTimeRange: { start: '2026-09-05T18:00' } }),
        ],
      });

      expect(new FakePostponementRules().votableDates(session).map((pd) => pd.id)).toEqual([
        'pd-mid',
        'pd-later',
      ]);
    });

    test('returns an empty list when no dates are votable', () => {
      const session = aSession({
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: false }),
          aProposedDate({ id: 'pd-2', votable: false }),
        ],
      });

      expect(new FakePostponementRules().votableDates(session)).toEqual([]);
    });
  });

  describe('pollDates', () => {
    test('returns every votable date, opponent-non-votable included, for the organizer team', () => {
      const session = aSession({
        organizerTeam: 'home',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false }),
          aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true }),
          aProposedDate({ id: 'pd-3', votable: false }),
        ],
      });

      expect(new FakePostponementRules().pollDates(session, 'home').map((pd) => pd.id)).toEqual([
        'pd-1',
        'pd-2',
      ]);
    });

    test('hides opponent-non-votable dates from the opponent team poll only', () => {
      const session = aSession({
        organizerTeam: 'home',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false }),
          aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true }),
        ],
      });

      expect(new FakePostponementRules().pollDates(session, 'away').map((pd) => pd.id)).toEqual([
        'pd-2',
      ]);
    });

    test('treats the non-organizer side as the opponent regardless of home/away', () => {
      const session = aSession({
        organizerTeam: 'away',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false }),
          aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true }),
        ],
      });

      expect(new FakePostponementRules().pollDates(session, 'home').map((pd) => pd.id)).toEqual([
        'pd-2',
      ]);
    });
  });

  describe('confirmDate', () => {
    test('confirms a votable, opponent-votable, accepted date and locks the session', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
        ],
      });

      const updated = new FakePostponementRules().confirmDate(session, 'pd-1');

      expect(updated.status).toBe('Confirmed');
      expect(updated.confirmedProposedDateId).toBe('pd-1');
    });

    test('is a no-op for a date that is not votable', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: false, opponentVotable: true, accepted: true }),
        ],
      });

      const updated = new FakePostponementRules().confirmDate(session, 'pd-1');

      expect(updated).toBe(session);
      expect(updated.status).toBe('Voting');
      expect(updated.confirmedProposedDateId).toBeUndefined();
    });

    test('is a no-op for a votable date that is not accepted', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: false }),
        ],
      });

      const updated = new FakePostponementRules().confirmDate(session, 'pd-1');

      expect(updated).toBe(session);
      expect(updated.status).toBe('Voting');
    });

    test('is a no-op for a votable, accepted date the opponent has made non-votable', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false, accepted: true }),
        ],
      });

      const updated = new FakePostponementRules().confirmDate(session, 'pd-1');

      expect(updated).toBe(session);
      expect(updated.status).toBe('Voting');
    });

    test('is a no-op for an unknown date', () => {
      const session = aSession({ status: 'Voting', proposedDates: [aProposedDate()] });

      const updated = new FakePostponementRules().confirmDate(session, 'ghost');

      expect(updated).toBe(session);
    });

    test('is idempotent: confirming the same date twice keeps the same state', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
        ],
      });

      const first = new FakePostponementRules().confirmDate(session, 'pd-1');
      const second = new FakePostponementRules().confirmDate(first, 'pd-1');

      expect(second).toEqual(first);
      expect(second.status).toBe('Confirmed');
      expect(second.confirmedProposedDateId).toBe('pd-1');
    });

    test('does not replace a locked date after the postponement is already confirmed', () => {
      const session = aSession({
        status: 'Confirmed',
        confirmedProposedDateId: 'pd-1',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
          aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true, accepted: true }),
        ],
      });

      const updated = new FakePostponementRules().confirmDate(session, 'pd-2');

      expect(updated).toBe(session);
      expect(updated.confirmedProposedDateId).toBe('pd-1');
    });
  });

  describe('reopen', () => {
    test('returns to Voting, increments reopenCount, and keeps history, votes, and flags', () => {
      const session = aSession({
        status: 'Confirmed',
        reopenCount: 0,
        confirmedProposedDateId: 'pd-1',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: false, accepted: true }),
          aProposedDate({ id: 'pd-2', votable: false, opponentVotable: true, accepted: false }),
        ],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
      });

      const updated = new FakePostponementRules().reopen(session);

      expect(updated.status).toBe('Voting');
      expect(updated.reopenCount).toBe(1);
      expect(updated.confirmedProposedDateId).toBe('pd-1');
      expect(updated.proposedDates).toEqual(session.proposedDates);
      expect(updated.votes).toEqual(session.votes);
    });

    test('keeps the session in Voting when reopened twice', () => {
      const session = aSession({
        status: 'Confirmed',
        reopenCount: 1,
        confirmedProposedDateId: 'pd-1',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });

      const updated = new FakePostponementRules().reopen(session);

      expect(updated.status).toBe('Voting');
      expect(updated.reopenCount).toBe(2);
    });
  });

  describe('deleteProposedDate', () => {
    test('removes the date and cascade-deletes its votes, keeping other dates and votes', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'player-2', type: 'No' }),
          aVote({ proposedDateId: 'pd-2', participantId: 'player-1', type: 'IfNecessary' }),
        ],
      });

      const updated = new FakePostponementRules().deleteProposedDate(session, 'pd-1');

      expect(updated.proposedDates.map((pd) => pd.id)).toEqual(['pd-2']);
      expect(updated.votes).toEqual([expect.objectContaining({ proposedDateId: 'pd-2' })]);
    });

    test('is a no-op for an unknown date id', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
      });

      const updated = new FakePostponementRules().deleteProposedDate(session, 'ghost');

      expect(updated).toEqual(session);
    });

    test('clears a dangling confirmedProposedDateId when the confirmed-history date is deleted', () => {
      const session = aSession({
        status: 'Voting',
        confirmedProposedDateId: 'pd-1',
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });

      const updated = new FakePostponementRules().deleteProposedDate(session, 'pd-1');

      expect(updated.confirmedProposedDateId).toBeUndefined();
    });

    test('moves a Voting Postponement back to Draft when its last proposed date is deleted', () => {
      const session = aSession({
        status: 'Voting',
        reopenCount: 1,
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [aVote({ id: 'v1', proposedDateId: 'pd-1' })],
      });

      const updated = new FakePostponementRules().deleteProposedDate(session, 'pd-1');

      expect(updated).toMatchObject({
        status: 'Draft',
        proposedDates: [],
        votes: [],
        reopenCount: 1,
      });
    });

    test('keeps Voting while other proposed dates remain', () => {
      const session = aSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
      });

      const updated = new FakePostponementRules().deleteProposedDate(session, 'pd-1');

      expect(updated.status).toBe('Voting');
    });
  });

  describe('teamCompletion', () => {
    const homePlayers = [
      aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' }),
      aPlayer({ id: 'p2', name: 'JoinedElsewhere', teamId: 'home' }),
      aPlayer({ id: 'p3', name: 'RosterOnly', teamId: 'home' }),
    ];

    test('counts voted, uses all team players as denominator, and marks never-joined players', () => {
      const session = aSession({
        players: [...homePlayers, aPlayer({ id: 'a1', name: 'Away', teamId: 'away' })],
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-2', participantId: 'p2', type: 'No' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'a1', type: 'Yes' }),
        ],
      });

      const completion = new FakePostponementRules().teamCompletion(session, 'home');

      expect(completion['pd-1']).toEqual({
        voted: 1,
        total: 3,
        nonVoters: [
          { playerId: 'p2', playerName: 'JoinedElsewhere', joined: true },
          { playerId: 'p3', playerName: 'RosterOnly', joined: false },
        ],
      });
      expect(completion['pd-2']).toEqual({
        voted: 1,
        total: 3,
        nonVoters: [
          { playerId: 'p3', playerName: 'RosterOnly', joined: false },
          { playerId: 'p1', playerName: 'Voter', joined: true },
        ],
      });
    });

    test('returns an empty result when the team has no proposed dates', () => {
      const session = aSession({ players: homePlayers });

      const completion = new FakePostponementRules().teamCompletion(session, 'home');

      expect(completion).toEqual({});
    });
  });

  describe('ownTeamResults', () => {
    const teamPlayers = [
      aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' }),
      aPlayer({ id: 'p2', name: 'SitsOut', teamId: 'home' }),
    ];

    test('shows each player vote type per date or null for no vote, with the N/M count and never-joined marking', () => {
      const session = aSession({
        players: [...teamPlayers, aPlayer({ id: 'a1', name: 'Away', teamId: 'away' })],
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-2', participantId: 'p1', type: 'IfNecessary' }),
        ],
      });

      const results = new FakePostponementRules().ownTeamResults(session, 'home');

      expect(results).toMatchObject([
        {
          dateId: 'pd-1',
          votes: [
            { playerId: 'p2', playerName: 'SitsOut', vote: null },
            { playerId: 'p1', playerName: 'Voter', vote: 'Yes' },
          ],
          voted: 1,
          total: 2,
          nonVoters: [{ playerId: 'p2', playerName: 'SitsOut', joined: false }],
        },
        {
          dateId: 'pd-2',
          votes: [
            { playerId: 'p2', playerName: 'SitsOut', vote: null },
            { playerId: 'p1', playerName: 'Voter', vote: 'IfNecessary' },
          ],
          voted: 1,
          total: 2,
          nonVoters: [{ playerId: 'p2', playerName: 'SitsOut', joined: false }],
        },
      ]);
    });

    // "Joined" is per player, not per date: a vote on any date counts.
    test('marks a player joined on every date once they voted on any', () => {
      const session = aSession({
        players: teamPlayers,
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'No' })],
      });

      const results = new FakePostponementRules().ownTeamResults(session, 'home');

      expect(
        results.map((result) => result.votes.map((cell) => [cell.playerId, cell.joined])),
      ).toEqual([
        [
          ['p2', false],
          ['p1', true],
        ],
        [
          ['p2', false],
          ['p1', true],
        ],
      ]);
    });

    test('uses every team player as the denominator even when no one voted', () => {
      const session = aSession({
        players: teamPlayers,
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });

      const [result] = new FakePostponementRules().ownTeamResults(session, 'home');

      expect(result).toEqual({
        dateId: 'pd-1',
        start: '2025-09-01T20:00:00',
        votes: [
          { playerId: 'p2', playerName: 'SitsOut', vote: null, joined: false },
          { playerId: 'p1', playerName: 'Voter', vote: null, joined: false },
        ],
        voted: 0,
        total: 2,
        nonVoters: [
          { playerId: 'p2', playerName: 'SitsOut', joined: false },
          { playerId: 'p1', playerName: 'Voter', joined: false },
        ],
      });
    });

    test('excludes opponent-team votes and players', () => {
      const session = aSession({
        players: [
          aPlayer({ id: 'p1', name: 'Home', teamId: 'home' }),
          aPlayer({ id: 'a1', name: 'Away', teamId: 'away' }),
        ],
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [
          aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
          aVote({ proposedDateId: 'pd-1', participantId: 'a1', type: 'No' }),
        ],
      });

      const [result] = new FakePostponementRules().ownTeamResults(session, 'home');

      expect(result).toEqual({
        dateId: 'pd-1',
        start: '2025-09-01T20:00:00',
        votes: [{ playerId: 'p1', playerName: 'Home', vote: 'Yes', joined: true }],
        voted: 1,
        total: 1,
        nonVoters: [],
      });
    });

    test('lists the players in roster order', () => {
      const session = aSession({ players: teamPlayers, proposedDates: [aProposedDate()] });

      const [result] = new FakePostponementRules().ownTeamResults(session, 'home');

      const roster = teamRoster(session, 'home').map((p) => p.name);
      expect(roster).toEqual(['SitsOut', 'Voter']);
      expect(result?.votes.map((cell) => cell.playerName)).toEqual(roster);
      expect(result?.nonVoters.map((nonVoter) => nonVoter.playerName)).toEqual(roster);
    });

    test('returns an empty array when the team has no proposed dates', () => {
      const session = aSession({ players: teamPlayers });

      expect(new FakePostponementRules().ownTeamResults(session, 'home')).toEqual([]);
    });
  });

  describe('availabilityRanking', () => {
    const rules = new FakePostponementRules();

    const homePlayers = [
      aPlayer({ id: 'h1', name: 'H1', teamId: 'home' }),
      aPlayer({ id: 'h2', name: 'H2', teamId: 'home' }),
      aPlayer({ id: 'h3', name: 'H3', teamId: 'home' }),
      aPlayer({ id: 'h4', name: 'H4', teamId: 'home' }),
    ];
    const awayPlayers = [
      aPlayer({ id: 'a1', name: 'A1', teamId: 'away' }),
      aPlayer({ id: 'a2', name: 'A2', teamId: 'away' }),
      aPlayer({ id: 'a3', name: 'A3', teamId: 'away' }),
    ];

    function votesFrom(rows: [string, string, Vote['type']][]): Vote[] {
      return rows.map(([proposedDateId, participantId, type], index) =>
        aVote({ id: `v-${index}`, proposedDateId, participantId, type }),
      );
    }

    function fullYesOn(dateId: string): [string, string, Vote['type']][] {
      return ['h1', 'h2', 'h3', 'h4'].map((player) => [dateId, player, 'Yes']);
    }

    function rankingSession(
      proposedDates: ProposedDate[],
      votes: Vote[],
    ): ReturnType<typeof aSession> {
      return aSession({
        status: 'Voting',
        organizerTeam: 'home',
        players: [...homePlayers, ...awayPlayers],
        proposedDates,
        votes,
      });
    }

    function rankKinds(groups: AvailabilityGroup[]): AvailabilityGroupKind[] {
      return groups.map((group) => group.kind);
    }

    function dateIds(groups: AvailabilityGroup[], kind: AvailabilityGroupKind): string[] {
      return groups.find((group) => group.kind === kind)?.dates.map((pd) => pd.id) ?? [];
    }

    test('uses the closed union of the four group kinds', () => {
      expectTypeOf<AvailabilityGroupKind>().toEqualTypeOf<
        'fullStrength' | 'withIfNecessary' | 'reducedStrength' | 'notPlayable'
      >();
    });

    test('ranks a date with firm Yes votes at maxPlayers in full strength', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-at' })],
        votesFrom([
          ['pd-at', 'h1', 'Yes'],
          ['pd-at', 'h2', 'Yes'],
          ['pd-at', 'h3', 'Yes'],
        ]),
      );

      const groups = rules.availabilityRanking(session, 'home');

      expect(rankKinds(groups)).toEqual(['fullStrength']);
      expect(dateIds(groups, 'fullStrength')).toEqual(['pd-at']);
    });

    test('ranks a date with firm Yes votes above maxPlayers in full strength', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-above' })],
        votesFrom(fullYesOn('pd-above')),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'fullStrength')).toEqual([
        'pd-above',
      ]);
    });

    test('ranks a date that reaches maxPlayers only via IfNecessary votes in with-necessary, not full strength', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-if' })],
        votesFrom([
          ['pd-if', 'h1', 'Yes'],
          ['pd-if', 'h2', 'Yes'],
          ['pd-if', 'h3', 'IfNecessary'],
        ]),
      );

      expect(rankKinds(rules.availabilityRanking(session, 'home'))).toEqual(['withIfNecessary']);
    });

    test('ranks a date with availability above maxPlayers but not enough firm Yes in with-necessary', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-if-above' })],
        votesFrom([
          ['pd-if-above', 'h1', 'Yes'],
          ['pd-if-above', 'h2', 'IfNecessary'],
          ['pd-if-above', 'h3', 'IfNecessary'],
          ['pd-if-above', 'h4', 'IfNecessary'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'withIfNecessary')).toEqual([
        'pd-if-above',
      ]);
    });

    test('ranks a date just below maxPlayers availability (at the reduced-strength floor) in reduced strength', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-reduced' })],
        votesFrom([
          ['pd-reduced', 'h1', 'Yes'],
          ['pd-reduced', 'h2', 'Yes'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'reducedStrength')).toEqual([
        'pd-reduced',
      ]);
    });

    test('sinks a date just below the reduced-strength floor into not-playable', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-short' })],
        votesFrom([['pd-short', 'h1', 'Yes']]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'notPlayable')).toEqual([
        'pd-short',
      ]);
    });

    test('forces a non-votable date with a full-strength tally into not-playable for the organizer team', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-closed', votable: false })],
        votesFrom([
          ['pd-closed', 'h1', 'Yes'],
          ['pd-closed', 'h2', 'Yes'],
          ['pd-closed', 'h3', 'Yes'],
        ]),
      );

      const groups = rules.availabilityRanking(session, 'home');

      expect(rankKinds(groups)).toEqual(['notPlayable']);
      expect(dateIds(groups, 'notPlayable')).toEqual(['pd-closed']);
    });

    test('hides non-votable dates entirely when ranking the non-organizer team', () => {
      const session = rankingSession(
        [aProposedDate({ id: 'pd-closed', votable: false })],
        votesFrom(fullYesOn('pd-closed')),
      );

      expect(rules.availabilityRanking(session, 'away')).toEqual([]);
    });

    test('cascades dates across all four groups, in order', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-full', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({ id: 'pd-with', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({ id: 'pd-reduced', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({ id: 'pd-none', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({
            id: 'pd-closed',
            votable: false,
            dateTimeRange: { start: '2026-09-12T18:00' },
          }),
        ],
        votesFrom([
          ['pd-full', 'h1', 'Yes'],
          ['pd-full', 'h2', 'Yes'],
          ['pd-full', 'h3', 'Yes'],
          ['pd-with', 'h1', 'Yes'],
          ['pd-with', 'h2', 'Yes'],
          ['pd-with', 'h3', 'IfNecessary'],
          ['pd-reduced', 'h1', 'Yes'],
          ['pd-reduced', 'h2', 'IfNecessary'],
          ['pd-closed', 'h1', 'Yes'],
          ['pd-closed', 'h2', 'Yes'],
          ['pd-closed', 'h3', 'Yes'],
        ]),
      );

      expect(rules.availabilityRanking(session, 'home').map((group) => group.kind)).toEqual([
        'fullStrength',
        'withIfNecessary',
        'reducedStrength',
        'notPlayable',
      ]);
    });

    test('orders full strength by firm Yes desc, then IfNecessary desc, then start asc, then id', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-a', dateTimeRange: { start: '2026-09-12T09:00' } }),
          aProposedDate({ id: 'pd-b', dateTimeRange: { start: '2026-09-12T12:00' } }),
          aProposedDate({ id: 'pd-d', dateTimeRange: { start: '2026-09-12T12:00' } }),
          aProposedDate({ id: 'pd-c', dateTimeRange: { start: '2026-09-12T15:00' } }),
          aProposedDate({ id: 'pd-e', dateTimeRange: { start: '2026-09-12T10:00' } }),
        ],
        votesFrom([
          ['pd-a', 'h1', 'Yes'],
          ['pd-a', 'h2', 'Yes'],
          ['pd-a', 'h3', 'Yes'],
          ['pd-b', 'h1', 'Yes'],
          ['pd-b', 'h2', 'Yes'],
          ['pd-b', 'h3', 'Yes'],
          ['pd-b', 'h4', 'IfNecessary'],
          ['pd-d', 'h1', 'Yes'],
          ['pd-d', 'h2', 'Yes'],
          ['pd-d', 'h3', 'Yes'],
          ['pd-d', 'h4', 'IfNecessary'],
          ['pd-c', 'h1', 'Yes'],
          ['pd-c', 'h2', 'Yes'],
          ['pd-c', 'h3', 'Yes'],
          ['pd-c', 'h4', 'Yes'],
          ['pd-e', 'h1', 'Yes'],
          ['pd-e', 'h2', 'Yes'],
          ['pd-e', 'h3', 'Yes'],
          ['pd-e', 'h4', 'IfNecessary'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'fullStrength')).toEqual([
        'pd-c',
        'pd-e',
        'pd-b',
        'pd-d',
        'pd-a',
      ]);
    });

    test('orders with-necessary by availability desc, then start asc, then id', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-f', dateTimeRange: { start: '2026-09-12T11:00' } }),
          aProposedDate({ id: 'pd-g', dateTimeRange: { start: '2026-09-12T09:00' } }),
          aProposedDate({ id: 'pd-h', dateTimeRange: { start: '2026-09-12T09:00' } }),
          aProposedDate({ id: 'pd-i', dateTimeRange: { start: '2026-09-12T10:00' } }),
        ],
        votesFrom([
          ['pd-f', 'h1', 'Yes'],
          ['pd-f', 'h2', 'IfNecessary'],
          ['pd-f', 'h3', 'IfNecessary'],
          ['pd-f', 'h4', 'IfNecessary'],
          ['pd-g', 'h1', 'Yes'],
          ['pd-g', 'h2', 'Yes'],
          ['pd-g', 'h3', 'IfNecessary'],
          ['pd-h', 'h1', 'Yes'],
          ['pd-h', 'h2', 'Yes'],
          ['pd-h', 'h3', 'IfNecessary'],
          ['pd-i', 'h1', 'Yes'],
          ['pd-i', 'h2', 'IfNecessary'],
          ['pd-i', 'h3', 'IfNecessary'],
          ['pd-i', 'h4', 'IfNecessary'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'withIfNecessary')).toEqual([
        'pd-i',
        'pd-f',
        'pd-g',
        'pd-h',
      ]);
    });

    test('orders reduced strength by availability desc, then start asc, then id', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-j', dateTimeRange: { start: '2026-09-12T14:00' } }),
          aProposedDate({ id: 'pd-k', dateTimeRange: { start: '2026-09-12T09:00' } }),
        ],
        votesFrom([
          ['pd-j', 'h1', 'Yes'],
          ['pd-j', 'h2', 'Yes'],
          ['pd-k', 'h1', 'Yes'],
          ['pd-k', 'h2', 'IfNecessary'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'reducedStrength')).toEqual([
        'pd-k',
        'pd-j',
      ]);
    });

    test('orders not-playable by availability desc, then start asc, with non-votable dates among them', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-l', dateTimeRange: { start: '2026-09-12T13:00' } }),
          aProposedDate({ id: 'pd-m', dateTimeRange: { start: '2026-09-12T09:00' } }),
          aProposedDate({
            id: 'pd-n',
            votable: false,
            dateTimeRange: { start: '2026-09-12T08:00' },
          }),
        ],
        votesFrom([
          ['pd-n', 'h1', 'Yes'],
          ['pd-n', 'h2', 'Yes'],
          ['pd-n', 'h3', 'Yes'],
          ['pd-m', 'h1', 'Yes'],
        ]),
      );

      expect(dateIds(rules.availabilityRanking(session, 'home'), 'notPlayable')).toEqual([
        'pd-n',
        'pd-m',
        'pd-l',
      ]);
    });

    test('omits empty groups and returns an empty list when there are no dates', () => {
      const reducedOnly = rankingSession(
        [aProposedDate({ id: 'pd-reduced' })],
        votesFrom([
          ['pd-reduced', 'h1', 'Yes'],
          ['pd-reduced', 'h2', 'Yes'],
        ]),
      );

      expect(rankKinds(rules.availabilityRanking(reducedOnly, 'home'))).toEqual([
        'reducedStrength',
      ]);
      expect(rules.availabilityRanking(aSession(), 'home')).toEqual([]);
    });

    test('ranks each team by its own votes only', () => {
      const session = rankingSession(
        [
          aProposedDate({ id: 'pd-1', dateTimeRange: { start: '2026-09-12T18:00' } }),
          aProposedDate({ id: 'pd-2', dateTimeRange: { start: '2026-09-12T19:00' } }),
        ],
        votesFrom([
          ['pd-1', 'h1', 'Yes'],
          ['pd-1', 'h2', 'Yes'],
          ['pd-1', 'h3', 'Yes'],
          ['pd-1', 'a1', 'Yes'],
          ['pd-2', 'h1', 'Yes'],
          ['pd-2', 'a1', 'Yes'],
          ['pd-2', 'a2', 'Yes'],
          ['pd-2', 'a3', 'IfNecessary'],
        ]),
      );

      const home = rules.availabilityRanking(session, 'home');
      expect(rankKinds(home)).toEqual(['fullStrength', 'notPlayable']);
      expect(dateIds(home, 'fullStrength')).toEqual(['pd-1']);
      expect(dateIds(home, 'notPlayable')).toEqual(['pd-2']);

      const away = rules.availabilityRanking(session, 'away');
      expect(rankKinds(away)).toEqual(['withIfNecessary', 'notPlayable']);
      expect(dateIds(away, 'withIfNecessary')).toEqual(['pd-2']);
      expect(dateIds(away, 'notPlayable')).toEqual(['pd-1']);
    });
  });

  describe('create', () => {
    test('builds a Draft Postponement with the draft invariants, the id from the seam and the given createdAt', () => {
      const session = new FakePostponementRules().create(
        {
          homeTeam: 'Thun',
          guestTeam: 'Ostermundigen',
          originalMatchDateTime: '2026-08-29T16:00',
          locale: 'de-CH',
          organizerTeam: 'home',
          players: [aPlayer()],
          venues: [],
          organizerCaptainPasswordHash: 'organizer-captain-hash',
          opponentCaptainPasswordHash: 'opponent-captain-hash',
          homePlayerPasswordHash: 'home-player-hash',
          awayPlayerPasswordHash: 'away-player-hash',
          opponentCaptainPassword: 'opponent-captain-pw',
          homePlayerPassword: 'home-player-pw',
          awayPlayerPassword: 'away-player-pw',
        },
        CREATED_AT,
      );

      expect(session).toEqual({
        id: 'id-1',
        clubId: DEFAULT_CLUB_ID,
        name: 'Thun gegen Ostermundigen – 29.08.2026 16:00',
        matchFormat: DEFAULT_MATCH_FORMAT,
        homeTeam: 'Thun',
        guestTeam: 'Ostermundigen',
        organizerCaptainPasswordHash: 'organizer-captain-hash',
        opponentCaptainPasswordHash: 'opponent-captain-hash',
        homePlayerPasswordHash: 'home-player-hash',
        awayPlayerPasswordHash: 'away-player-hash',
        opponentCaptainPassword: 'opponent-captain-pw',
        homePlayerPassword: 'home-player-pw',
        awayPlayerPassword: 'away-player-pw',
        status: 'Draft',
        organizerTeam: 'home',
        reopenCount: 0,
        checkTimes: {},
        players: [aPlayer()],
        venues: [],
        proposedDates: [],
        votes: [],
        originalMatchDateTime: '2026-08-29T16:00',
        createdAt: '2025-01-01T00:00:00.000Z',
      });
    });

    test('keeps every Player of a scraped roster that repeats a name, suffixing the later ones', () => {
      const session = new FakePostponementRules().create(
        {
          homeTeam: 'Thun',
          guestTeam: 'Ostermundigen',
          locale: 'de-CH',
          organizerTeam: 'home',
          players: [
            aPlayer({ id: 'h1', name: 'Anna Meier', teamId: 'home' }),
            aPlayer({ id: 'h2', name: 'Anna Meier', teamId: 'home' }),
          ],
          venues: [],
          organizerCaptainPasswordHash: 'organizer-captain-hash',
          opponentCaptainPasswordHash: 'opponent-captain-hash',
          homePlayerPasswordHash: 'home-player-hash',
          awayPlayerPasswordHash: 'away-player-hash',
          opponentCaptainPassword: 'opponent-captain-pw',
          homePlayerPassword: 'home-player-pw',
          awayPlayerPassword: 'away-player-pw',
        },
        CREATED_AT,
      );

      expect(session.players).toEqual([
        aPlayer({ id: 'h1', name: 'Anna Meier', teamId: 'home' }),
        aPlayer({ id: 'h2', name: 'Anna Meier (2)', teamId: 'home' }),
      ]);
    });

    test('stamps the default match format and the creation input exposes no format field', () => {
      const session = new FakePostponementRules().create(
        {
          homeTeam: 'Home',
          guestTeam: 'Guest',
          locale: 'en-US',
          organizerTeam: 'home',
          players: [],
          venues: [],
          organizerCaptainPasswordHash: 'organizer-captain-hash',
          opponentCaptainPasswordHash: 'opponent-captain-hash',
          homePlayerPasswordHash: 'home-player-hash',
          awayPlayerPasswordHash: 'away-player-hash',
          opponentCaptainPassword: 'opponent-captain-pw',
          homePlayerPassword: 'home-player-pw',
          awayPlayerPassword: 'away-player-pw',
        },
        CREATED_AT,
      );

      expect(session.matchFormat).toEqual(DEFAULT_MATCH_FORMAT);
      expectTypeOf<CreatePostponementInput>().not.toHaveProperty('matchFormat');
    });

    test('takes the club id when given and leaves hashing to the caller', () => {
      const session = new FakePostponementRules().create(
        {
          homeTeam: 'Home',
          guestTeam: 'Guest',
          locale: 'en-US',
          clubId: 'club-42',
          organizerTeam: 'away',
          players: [],
          venues: [],
          organizerCaptainPasswordHash: 'organizer-captain-hash',
          opponentCaptainPasswordHash: 'opponent-captain-hash',
          homePlayerPasswordHash: 'home-player-hash',
          awayPlayerPasswordHash: 'away-player-hash',
          opponentCaptainPassword: 'opponent-captain-pw',
          homePlayerPassword: 'home-player-pw',
          awayPlayerPassword: 'away-player-pw',
        },
        CREATED_AT,
      );

      expect(session.clubId).toBe('club-42');
      expect(session.name).toBe('Home vs Guest');
      expect(session.organizerCaptainPasswordHash).toBe('organizer-captain-hash');
      expect(session.homePlayerPasswordHash).toBe('home-player-hash');
    });
  });

  describe('default seams', () => {
    test('produce distinct ids', () => {
      const rules = new PostponementRules();

      expect(rules.newId()).not.toBe(rules.newId());
    });
  });
});
