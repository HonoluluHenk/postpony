import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, test } from 'vitest';
import { fixedClock } from '../clock';
import { DEFAULT_MATCH_FORMAT } from '../models';
import { PostponementRules } from '../postponement';
import { runScheduleCheck } from '../schedule-check';
import {
  aCheckableSession,
  aConfirmedSession,
  aPlayer,
  aProposedDate,
  aSession,
  aVenue,
  aVote,
} from './builders';

describe('builders', () => {
  describe('aPlayer', () => {
    test('returns a fully-populated player by default', () => {
      expect(aPlayer()).toEqual({
        id: 'player-1',
        name: 'Test Player',
        teamId: 'home',
      });
    });

    test('applies partial overrides', () => {
      const player = aPlayer({ id: 'player-2', name: 'Bob' });
      expect(player.id).toBe('player-2');
      expect(player.name).toBe('Bob');
      expect(player.teamId).toBe('home');
    });
  });

  describe('aProposedDate', () => {
    test('returns a fully-populated proposed date by default', () => {
      expect(aProposedDate()).toEqual({
        id: 'proposed-date-1',
        sessionId: 'test-session',
        dateTimeRange: {
          start: '2025-09-01T20:00:00',
          end: '2025-09-01T22:00:00',
        },
        proposerId: 'player-1',
        votable: true,
        opponentVotable: true,
        accepted: false,
        venueNumber: 1,
      });
    });

    test('deep-merges nested dateTimeRange overrides', () => {
      const proposedDate = aProposedDate({ dateTimeRange: { start: '2025-10-01T18:00:00' } });
      expect(proposedDate.dateTimeRange.start).toBe('2025-10-01T18:00:00');
      expect(proposedDate.dateTimeRange.end).toBe('2025-09-01T22:00:00');
    });

    test('accepts an optional venue occupancy limit', () => {
      expect(aProposedDate({ venueOccupancyLimit: 2 }).venueOccupancyLimit).toBe(2);
      expect(aProposedDate()).not.toHaveProperty('venueOccupancyLimit');
    });
  });

  describe('aVote', () => {
    test('returns a fully-populated vote by default', () => {
      expect(aVote()).toEqual({
        id: 'vote-1',
        proposedDateId: 'proposed-date-1',
        participantId: 'player-1',
        type: 'Yes',
      });
    });

    test('applies literal-union overrides', () => {
      expect(aVote({ type: 'IfNecessary' }).type).toBe('IfNecessary');
    });
  });

  describe('aSession', () => {
    test('returns a fully-populated session with every required field', () => {
      expect(aSession()).toEqual({
        id: 'test-session',
        clubId: 'test-club',
        name: 'Test Postponement',
        matchFormat: DEFAULT_MATCH_FORMAT,
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        organizerCaptainPasswordHash: 'hashed-organizer-captain-pw',
        opponentCaptainPasswordHash: 'hashed-opponent-captain-pw',
        homePlayerPasswordHash: 'hashed-home-player-pw',
        awayPlayerPasswordHash: 'hashed-away-player-pw',
        opponentCaptainPassword: 'opponent-captain-pw',
        homePlayerPassword: 'home-player-pw',
        awayPlayerPassword: 'away-player-pw',
        status: 'Draft',
        organizerTeam: 'home',
        reopenCount: 0,
        checkTimes: {},
        players: [],
        venues: [],
        proposedDates: [],
        votes: [],
        createdAt: '2025-01-01T00:00:00.000Z',
      });
    });

    test('overrides only the given field, keeping other defaults', () => {
      const session = aSession({ status: 'Voting' });
      expect(session.status).toBe('Voting');
      expect(session.id).toBe('test-session');
      expect(session.clubId).toBe('test-club');
    });

    test('composes nested entities', () => {
      const session = aSession({
        players: [aPlayer(), aPlayer({ id: 'player-2' })],
        proposedDates: [aProposedDate()],
      });
      expect(session.players).toMatchObject([
        { id: 'player-1', name: 'Test Player', teamId: 'home' },
        { id: 'player-2', name: 'Test Player', teamId: 'home' },
      ]);
      expect(session.proposedDates).toMatchObject([
        {
          id: 'proposed-date-1',
          sessionId: 'test-session',
          dateTimeRange: {
            start: '2025-09-01T20:00:00',
            end: '2025-09-01T22:00:00',
          },
          proposerId: 'player-1',
          votable: true,
        },
      ]);
    });
  });

  describe('aVenue', () => {
    test('returns a fully-populated venue by default', () => {
      expect(aVenue()).toEqual({
        venueNumber: 1,
        name: 'Turnhalle orange, UG, Schule Dennigkofen',
        shortName: 'Turnhalle orange',
        address: 'Dennigkofenweg 169',
        postalCode: '3072',
        city: 'Ostermundigen',
      });
    });

    test('applies partial overrides', () => {
      expect(aVenue({ venueNumber: 2 })).toMatchObject({ venueNumber: 2, city: 'Ostermundigen' });
    });
  });

  describe('aCheckableSession', () => {
    test('has what a Schedule Check needs to ask for all three schedules', async () => {
      const session = aCheckableSession();
      const asked: unknown[] = [];

      await runScheduleCheck(
        session,
        { kind: 'organizer-recheck' },
        fixedClock(Temporal.Instant.from('2026-08-25T06:00:00Z')),
        {
          teamSchedule: (team) => {
            asked.push(team);
            return Promise.resolve([]);
          },
          homeClubMatches: (clubId) => {
            asked.push(clubId);
            return Promise.resolve([]);
          },
        },
      );

      expect(asked).toEqual([session.homeTeamIdentity, session.guestTeamIdentity, session.clubId]);
      expect(session.originalMatchDateTime).toBe('2026-09-02T16:00');
    });

    test('takes overrides', () => {
      expect(aCheckableSession({ clubId: 'other-club', status: 'Voting' })).toMatchObject({
        clubId: 'other-club',
        status: 'Voting',
        originalMatchDateTime: '2026-09-02T16:00',
      });
    });
  });

  describe('aConfirmedSession', () => {
    test('is what confirming its date through the rules gives', () => {
      const confirmed = aConfirmedSession();

      expect(
        new PostponementRules().confirmDate({ ...confirmed, status: 'Voting' }, 'proposed-date-1'),
      ).toEqual(confirmed);
    });

    test('takes overrides; a replaced date list names its confirmed date', () => {
      const session = aConfirmedSession({
        confirmedProposedDateId: 'pd-b',
        proposedDates: [aProposedDate({ id: 'pd-a' }), aProposedDate({ id: 'pd-b' })],
      });

      expect(session).toMatchObject({
        status: 'Confirmed',
        confirmedProposedDateId: 'pd-b',
        proposedDates: [{ id: 'pd-a' }, { id: 'pd-b' }],
      });
    });
  });
});
