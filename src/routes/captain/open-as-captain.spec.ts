import { describe, expect, test } from 'vitest';
import { createApp, type MockOptions } from '../../lib/__test-utils__/create-app';
import {
  appWithStoredSession,
  SPEC_PASSWORD,
  specCaptainAccess,
  WRONG_PASSWORD,
} from './__test-utils__/spec-captain';
import { openAsCaptain } from './open-as-captain';

function pageUrl(password: string): string {
  return `https://game-scheduler.localhost:3000/spec/1?specPassword=${password}`;
}

describe('openAsCaptain', () => {
  test('answers with the Postponement and the loaded version a save needs', async () => {
    const app = await appWithStoredSession({ queries: { specPassword: SPEC_PASSWORD } });

    const { session, loaded } = await openAsCaptain(app, specCaptainAccess);
    await app.store.save({ ...session, name: 'Renamed' }, loaded);

    expect(session.name).toBe('Loaded');
    expect((await app.store.get('sess-1'))?.session.name).toBe('Renamed');
  });

  test('answers 404 for an unknown id', async () => {
    const app = createApp({ params: { id: 'missing' }, queries: { specPassword: SPEC_PASSWORD } });

    await expect(openAsCaptain(app, specCaptainAccess)).rejects.toMatchObject({
      status: 404,
      message: 'Session not found',
    });
  });

  test.each<[string, MockOptions]>([
    ['the request', { queries: { specPassword: SPEC_PASSWORD } }],
    [
      'the page URL when the request has none',
      { headers: { 'HX-Current-URL': pageUrl(SPEC_PASSWORD) } },
    ],
    [
      'the request before the page URL',
      { queries: { specPassword: SPEC_PASSWORD }, headers: { 'HX-Current-URL': pageUrl('wrong') } },
    ],
  ])('takes the password from %s', async (_source, options) => {
    const app = await appWithStoredSession(options);

    await expect(openAsCaptain(app, specCaptainAccess)).resolves.toMatchObject({
      session: { name: 'Loaded' },
    });
  });

  test.each<[string, MockOptions]>([
    ['a missing password', {}],
    ['a wrong password', { queries: { specPassword: 'wrong' } }],
    [
      'the password under the name of another role',
      { queries: { organizerPassword: SPEC_PASSWORD } },
    ],
    [
      'a wrong password of the request despite the right one in the page URL',
      { queries: { specPassword: 'wrong' }, headers: { 'HX-Current-URL': pageUrl(SPEC_PASSWORD) } },
    ],
    [
      'an empty password of the request despite the right one in the page URL',
      { queries: { specPassword: '' }, headers: { 'HX-Current-URL': pageUrl(SPEC_PASSWORD) } },
    ],
    [
      'a page URL without a password',
      { headers: { 'HX-Current-URL': 'https://localhost/spec/1' } },
    ],
    ['an unreadable page URL', { headers: { 'HX-Current-URL': 'not a url' } }],
  ])('refuses %s in the words of the role', async (_case, options) => {
    const app = await appWithStoredSession(options);

    await expect(openAsCaptain(app, specCaptainAccess)).rejects.toMatchObject(WRONG_PASSWORD);
  });
});
