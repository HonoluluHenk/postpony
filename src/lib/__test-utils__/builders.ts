import merge from 'lodash-es/merge';
import {
  DEFAULT_MATCH_FORMAT,
  type Player,
  type Postponement,
  type ProposedDate,
  type Venue,
  type Vote,
} from '../models';

/**
 * Deep-partial so nested objects (e.g. `dateTimeRange`) can be overridden field-by-field,
 * matching the deep-merge behaviour of `merge`.
 */
type DeepPartial<T> = T extends (infer U)[]
  ? DeepPartial<U>[]
  : T extends object
    ? { [P in keyof T]?: DeepPartial<T[P]> }
    : T;

export function aPlayer(overrides: DeepPartial<Player> = {}): Player {
  return merge(
    {
      id: 'player-1',
      name: 'Test Player',
      teamId: 'home',
    },
    overrides,
  );
}

export function aProposedDate(overrides: DeepPartial<ProposedDate> = {}): ProposedDate {
  // No limit by default; only generated dates with an explicit row selection carry one.
  // DeepPartial of nested objects (e.g. DateClashes) is not assignable to the full type;
  // the merge output is trusted, as the overrides are already typed.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
  return merge(
    {
      id: 'proposed-date-1',
      sessionId: 'test-session',
      dateTimeRange: {
        start: '2025-09-01T20:00:00',
        end: '2025-09-01T22:00:00',
      },
      proposerId: 'player-1',
      // dates are votable by both teams by default; tests that want a closed or
      // opponent-excluded date override the matching flag
      votable: true,
      opponentVotable: true,
      accepted: false,
      venueNumber: 1,
    },
    overrides,
  ) as ProposedDate;
}

/** A Proposed Date stored before venues existed: it carries no `venueNumber`. */
export function withoutVenueNumber(date: ProposedDate): ProposedDate {
  const { venueNumber: _venueNumber, ...legacy } = date;
  return legacy;
}

export function aVote(overrides: DeepPartial<Vote> = {}): Vote {
  return merge(
    {
      id: 'vote-1',
      proposedDateId: 'proposed-date-1',
      participantId: 'player-1',
      type: 'Yes',
    },
    overrides,
  );
}

export function aSession(overrides: DeepPartial<Postponement> = {}): Postponement {
  // DeepPartial of nested objects (e.g. ClickTtTeamIdentity) is not assignable to the full
  // type; the merge output is trusted, as the overrides are already typed.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
  return merge(
    {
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
    },
    overrides,
  ) as Postponement;
}

/** A venue as the scraper stores it. */
export function aVenue(overrides: DeepPartial<Venue> = {}): Venue {
  return merge(
    {
      venueNumber: 1,
      name: 'Turnhalle orange, UG, Schule Dennigkofen',
      shortName: 'Turnhalle orange',
      address: 'Dennigkofenweg 169',
      postalCode: '3072',
      city: 'Ostermundigen',
    },
    overrides,
  );
}

/**
 * A Postponement whose three schedules can all be checked: a known home club, a click-tt
 * Team Identity for both teams in a championship that names its season, and the date of
 * the postponed Match.
 */
export function aCheckableSession(overrides: DeepPartial<Postponement> = {}): Postponement {
  return aSession({
    clubId: '33282',
    originalMatchDateTime: '2026-09-02T16:00',
    homeTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
    guestTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
    ...overrides,
  });
}

/**
 * A Confirmed Postponement: the status together with what `confirmDate` ties to
 * it, a confirmed Proposed Date that is votable by both teams and accepted.
 * Overriding `proposedDates` replaces the list: name the confirmed one in
 * `confirmedProposedDateId` too.
 */
export function aConfirmedSession(overrides: DeepPartial<Postponement> = {}): Postponement {
  const confirmed = aProposedDate({ accepted: true });
  return aSession({
    status: 'Confirmed',
    confirmedProposedDateId: confirmed.id,
    proposedDates: [confirmed],
    ...overrides,
  });
}
