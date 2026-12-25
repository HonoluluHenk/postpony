import { describe, expect, test } from 'vitest';
import type { App } from '../../app';
import { aSession } from '../../lib/__test-utils__/builders';
import { createApp, type MockOptions } from '../../lib/__test-utils__/create-app';
import { hashPassword } from '../../lib/crypto-utils';
import { type CaptainAccess, openAsCaptain } from './open-as-captain';

const PASSWORD = 'spec-captain-pw';
const passwordHash = await hashPassword(PASSWORD);

/** A role only this spec knows, so neither real captain's set-up is under test. */
const specCaptain: CaptainAccess = {
  passwordParam: 'specPassword',
  passwordHash: (session) => session.organizerCaptainPasswordHash,
  wrongPassword: 'join_invalid_team',
};

const WRONG_PASSWORD = { status: 403, message: "Invalid team. Expected 'home' or 'away'." };

function pageUrl(password: string): string {
  return `https://game-scheduler.localhost:3000/spec/1?specPassword=${password}`;
}

async function appWithStoredSession(options: MockOptions = {}): Promise<App> {
  const app = createApp({ ...options, params: { id: 'sess-1' } });
  await app.store.create(
    aSession({ id: 'sess-1', name: 'Bern vs Thun', organizerCaptainPasswordHash: passwordHash }),
  );
  return app;
}

describe('openAsCaptain', () => {
  test('answers with the Postponement and the loaded version a save needs', async () => {
    const app = await appWithStoredSession({ queries: { specPassword: PASSWORD } });

    const { session, loaded } = await openAsCaptain(app, specCaptain);
    await app.store.save({ ...session, name: 'Renamed' }, loaded);

    expect(session.name).toBe('Bern vs Thun');
    expect((await app.store.get('sess-1'))?.session.name).toBe('Renamed');
  });

  test('answers 404 for an unknown id', async () => {
    const app = createApp({ params: { id: 'missing' }, queries: { specPassword: PASSWORD } });

    await expect(openAsCaptain(app, specCaptain)).rejects.toMatchObject({
      status: 404,
      message: 'Session not found',
    });
  });

  test.each<[string, MockOptions]>([
    ['the request', { queries: { specPassword: PASSWORD } }],
    [
      'the page URL when the request has none',
      { headers: { 'HX-Current-URL': pageUrl(PASSWORD) } },
    ],
    [
      'the request before the page URL',
      { queries: { specPassword: PASSWORD }, headers: { 'HX-Current-URL': pageUrl('wrong') } },
    ],
  ])('takes the password from %s', async (_source, options) => {
    const app = await appWithStoredSession(options);

    await expect(openAsCaptain(app, specCaptain)).resolves.toMatchObject({
      session: { name: 'Bern vs Thun' },
    });
  });

  test.each<[string, MockOptions]>([
    ['a missing password', {}],
    ['a wrong password', { queries: { specPassword: 'wrong' } }],
    ['the password under the name of another role', { queries: { organizerPassword: PASSWORD } }],
    [
      'a wrong password of the request despite the right one in the page URL',
      { queries: { specPassword: 'wrong' }, headers: { 'HX-Current-URL': pageUrl(PASSWORD) } },
    ],
    [
      'an empty password of the request despite the right one in the page URL',
      { queries: { specPassword: '' }, headers: { 'HX-Current-URL': pageUrl(PASSWORD) } },
    ],
    [
      'a page URL without a password',
      { headers: { 'HX-Current-URL': 'https://localhost/spec/1' } },
    ],
    ['an unreadable page URL', { headers: { 'HX-Current-URL': 'not a url' } }],
  ])('refuses %s in the words of the role', async (_case, options) => {
    const app = await appWithStoredSession(options);

    await expect(openAsCaptain(app, specCaptain)).rejects.toMatchObject(WRONG_PASSWORD);
  });
});
