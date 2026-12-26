import { expect, vi } from 'vitest';
import type { App } from '../../../app';
import { aProposedDate, aSession } from '../../../lib/__test-utils__/builders';
import { createApp, type MockOptions } from '../../../lib/__test-utils__/create-app';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { hashPassword } from '../../../lib/crypto-utils';
import { AppError } from '../../../lib/errors';
import type { Postponement } from '../../../lib/models';

export const OPPONENT_PASSWORD = 'opponent-captain-pw';
// ponytail: one precomputed hash shared by every seeded session, so the
// opponent-captain guard can be satisfied without a PBKDF2 derivation per test.
export const opponentPasswordHash = await hashPassword(OPPONENT_PASSWORD);

export function seedSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  return aSession({ opponentCaptainPasswordHash: opponentPasswordHash, ...overrides });
}

/** A request that carries the Opponent Captain's password. */
export function opponentApp(options: MockOptions = {}): App {
  return createApp({
    ...options,
    queries: { ...options.queries, opponentCaptainPassword: OPPONENT_PASSWORD },
  });
}

export const OPPONENT_CONFIRMED_MESSAGE =
  'The postponement is confirmed: you can no longer change proposed dates or players.';

// A stale tab or a hand-made request must not change a Confirmed Postponement (user decision: toggles too).
export async function expectOpponentConfirmedRejected(
  handler: (app: App) => Promise<Response>,
  queries: Record<string, string>,
  options: Pick<MockOptions, 'clickTT'> = {},
): Promise<void> {
  const session = seedSession({
    status: 'Confirmed',
    confirmedProposedDateId: 'pd-1',
    proposedDates: [
      aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
    ],
  });
  const app = opponentApp({
    params: { id: session.id },
    queries,
    headers: { 'HX-Request': 'true' },
    ...options,
  });
  await app.store.create(session);
  const saveSpy = vi.spyOn(app.store, 'save');

  await expect(handler(app)).rejects.toMatchObject({
    status: 409,
    message: OPPONENT_CONFIRMED_MESSAGE,
  });
  expect(saveSpy).not.toHaveBeenCalled();
}

export async function expectForbidden(promise: Promise<Response>): Promise<void> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect(error).toMatchObject({ status: 403, message: 'Invalid opponent captain password.' });
}

export async function expectOkAndAnnounced(response: Response, message: string): Promise<void> {
  expect(response.status).toBe(200);
  expectAnnounced(await response.text(), message);
}
