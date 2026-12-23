import { describe, expect, test } from 'vitest';
import type { App } from '../../app';
import { aConfirmedSession, aProposedDate } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { unfoldedIcal } from '../../lib/__test-utils__/unfolded-ical';
import { hashPassword } from '../../lib/crypto-utils';
import { StateError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { handleOpponentIcalGet } from './ical-get';

const OPPONENT_PASSWORD = 'opponent-captain-pw';
// ponytail: one precomputed hash shared by every seeded session, so the
// opponent-captain guard can be satisfied without a PBKDF2 derivation per test.
const opponentPasswordHash = await hashPassword(OPPONENT_PASSWORD);

function confirmedSession(overrides: Parameters<typeof aConfirmedSession>[0] = {}): Postponement {
  return aConfirmedSession({
    name: 'Thun vs Ostermundigen',
    opponentCaptainPasswordHash: opponentPasswordHash,
    organizerTeam: 'home',
    confirmedProposedDateId: 'pd-confirmed',
    proposedDates: [aProposedDate({ id: 'pd-other' }), aProposedDate({ id: 'pd-confirmed' })],
    ...overrides,
  });
}

/** Confirmed without a confirmed date: the store refuses a reference to a date that is gone. */
function sessionWithoutConfirmedDate(): Postponement {
  const { confirmedProposedDateId: _confirmed, ...session } = confirmedSession();
  return session;
}

async function appFor(
  session: Postponement,
  queries: Record<string, string> = { opponentCaptainPassword: OPPONENT_PASSWORD },
): Promise<App> {
  const app = createApp({ params: { id: session.id }, queries });
  await app.store.create(session);
  return app;
}

describe('handleOpponentIcalGet', () => {
  test('answers 404 for an unknown postponement', async () => {
    const app = createApp({
      params: { id: 'missing' },
      queries: { opponentCaptainPassword: OPPONENT_PASSWORD },
    });

    await expect(handleOpponentIcalGet(app)).rejects.toMatchObject({
      status: 404,
      message: 'Session not found',
    });
  });

  test.each([
    ['without a password', {}],
    ['with a wrong password', { opponentCaptainPassword: 'wrong' }],
  ])('answers 403 %s', async (_case, queries) => {
    const app = await appFor(confirmedSession(), queries);

    await expect(handleOpponentIcalGet(app)).rejects.toMatchObject({
      status: 403,
      message: 'Invalid opponent captain password.',
    });
  });

  test('returns a calendar file that holds only the confirmed date', async () => {
    const app = await appFor(confirmedSession());

    const response = await handleOpponentIcalGet(app);

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="Thun vs Ostermundigen.ics"',
    );
    const body = await unfoldedIcal(response);
    expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(body).toContain('UID:pd-confirmed@postpony');
    expect(body).toContain('STATUS:CONFIRMED');
  });

  // Calendar entries get forwarded: the link must not carry the captain password or lead to a page that needs one.
  test.each([
    ['home', 'away', 'away-player-pw'],
    ['away', 'home', 'home-player-pw'],
  ] as const)(
    "links to the join page of the Opponent Captain's team (organizer %s)",
    async (organizerTeam, team, token) => {
      const app = await appFor(confirmedSession({ organizerTeam }));

      const body = await unfoldedIcal(await handleOpponentIcalGet(app));

      const joinUrl = `https://game-scheduler.localhost:3000/join/test-session/${team}?token=${token}`;
      expect(body).toContain(`URL:${joinUrl}\r\n`);
      expect(body).toContain(`<a href="${joinUrl}">Open the postponement</a>`);
      expect(body).not.toContain('/edit/');
      expect(body).not.toContain('/opponent/');
      expect(body).not.toContain(OPPONENT_PASSWORD);
    },
  );

  // No page links here outside Confirmed; a stale tab or a hand-made request gets the state error.
  test.each<[string, Postponement]>([
    ['while voting', confirmedSession({ status: 'Voting' })],
    ['when the confirmed date is gone', sessionWithoutConfirmedDate()],
    // The page offers the link only for a confirmed date that is still offered; the route agrees.
    [
      'when the confirmed date is hidden',
      confirmedSession({ proposedDates: [aProposedDate({ id: 'pd-confirmed', votable: false })] }),
    ],
  ])('refuses %s', async (_case, session) => {
    const app = await appFor(session);

    const error = await handleOpponentIcalGet(app).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(StateError);
    expect(error).toMatchObject({
      status: 404,
      message: 'The calendar export is available once a date is confirmed.',
    });
  });
});
