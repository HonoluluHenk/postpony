import { expect, vi } from 'vitest';
import type { App } from '../../../../app';
import { aProposedDate, aSession } from '../../../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../../../lib/__test-utils__/clock';
import {
  createApp as createMockApp,
  type MockOptions,
} from '../../../../lib/__test-utils__/create-app';
import { hashPassword } from '../../../../lib/crypto-utils';
import type { Player, Postponement } from '../../../../lib/models';

export const FIXED_TODAY_ISO = '2026-08-25T08:00';

/** The Check Time of a check at FIXED_TODAY_ISO, 08:00 Swiss summer time. */
export const CHECKED_NOW = '2026-08-25T06:00:00.000Z';

// en-US date tokens the generator's From/To fields submit for the fixed "today"
// (2026-08-25) and the default window with an original match: anchor+4w.
export const FROM_TOKEN = '08/25/2026';
export const TO_TOKEN_ANCHOR = '09/30/2026';

export const ORGANIZER_PASSWORD = 'organizer-pw';
// ponytail: one precomputed hash shared by every seeded session, so the
// organizer-captain guard can be satisfied without a PBKDF2 derivation per test.
const organizerPasswordHash = await hashPassword(ORGANIZER_PASSWORD);

/** A request without the password, on FIXED_TODAY_ISO unless the options carry another clock. */
export function createApp(options: MockOptions = {}): App {
  return createMockApp({ clock: zurichClockAt(FIXED_TODAY_ISO), ...options });
}

/** The same as `createApp`, with the Organizer's Captain Password. */
export function editApp(options: MockOptions = {}): App {
  return createApp({
    ...options,
    queries: { ...options.queries, organizerPassword: ORGANIZER_PASSWORD },
  });
}

// A Postponement with Proposed Dates is never a Draft (the first date moves it to Voting).
export function seedSession(
  overrides: Parameters<typeof aSession>[0] = {},
  build: typeof aSession = aSession,
): Postponement {
  const status = (overrides.proposedDates?.length ?? 0) > 0 ? 'Voting' : 'Draft';
  return build({ organizerCaptainPasswordHash: organizerPasswordHash, status, ...overrides });
}

// A stale tab or a hand-made request must not change a Confirmed Postponement.
export async function expectConfirmedChangeRejected(
  handler: (app: App) => Promise<Response>,
  options: Pick<MockOptions, 'body' | 'queries' | 'locale' | 'clickTT'>,
  {
    players = [],
    message = 'Reopen the postponement to change proposed dates or players.',
  }: { players?: Player[]; message?: string } = {},
): Promise<void> {
  const confirmedDate = aProposedDate({ id: 'confirmed-date', votable: true, accepted: true });
  const session = seedSession({
    status: 'Confirmed',
    confirmedProposedDateId: confirmedDate.id,
    proposedDates: [confirmedDate, aProposedDate({ id: 'other-date' })],
    players,
  });
  const app = editApp({
    params: { id: session.id },
    headers: { 'HX-Request': 'true' },
    ...options,
  });
  await app.store.create(session);
  const saveSpy = vi.spyOn(app.store, 'save');

  await expect(handler(app)).rejects.toMatchObject({
    status: 409,
    message,
  });

  expect(saveSpy).not.toHaveBeenCalled();
}
