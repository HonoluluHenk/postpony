import type { App } from '../../../app';
import { aSession } from '../../../lib/__test-utils__/builders';
import { createApp, type MockOptions } from '../../../lib/__test-utils__/create-app';
import { hashPassword } from '../../../lib/crypto-utils';
import type { CaptainAccess } from '../open-as-captain';

export const SPEC_PASSWORD = 'spec-captain-pw';
const passwordHash = await hashPassword(SPEC_PASSWORD);

/** A role only the captain specs know, so neither real captain's set-up is under test. */
export const specCaptainAccess: CaptainAccess = {
  passwordParam: 'specPassword',
  passwordHash: (session) => session.organizerCaptainPasswordHash,
  wrongPassword: 'join_invalid_team',
};

/** What a wrong password is answered with, in the words of the spec-only role. */
export const WRONG_PASSWORD = {
  status: 403,
  message: "Invalid team. Expected 'home' or 'away'.",
};

/** A request for the stored Postponement "Loaded"; it carries a password only if the options do. */
export async function appWithStoredSession(options: MockOptions = {}): Promise<App> {
  const app = createApp({ ...options, params: { id: 'sess-1' } });
  await app.store.create(
    aSession({ id: 'sess-1', name: 'Loaded', organizerCaptainPasswordHash: passwordHash }),
  );
  return app;
}

/** The same as an HTMX request with the right password; an option replaces its default. */
export async function appAsSpecCaptain(options: MockOptions = {}): Promise<App> {
  return appWithStoredSession({
    queries: { specPassword: SPEC_PASSWORD },
    headers: { 'HX-Request': 'true' },
    ...options,
  });
}
