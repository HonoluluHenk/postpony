import { describe, expect, test } from 'vitest';
import { AppError } from '../../../lib/errors';
import { createApp, editApp, seedSession } from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { handleEditPlayersPost } from './players-post';

async function expectForbidden(promise: Promise<Response>): Promise<void> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).status).toBe(403);
  expect((error as AppError).message).toBe('Invalid organizer password.');
}

describe('organizer-captain authorization', () => {
  test('a bare edit GET without the password is refused with a 403', async () => {
    const session = seedSession();
    const app = createApp({ params: { id: session.id } });
    await app.store.create(session);

    await expectForbidden(handleEditGet(app));
  });

  test('an edit GET with a wrong password is refused with a 403', async () => {
    const session = seedSession();
    const app = createApp({
      params: { id: session.id },
      queries: { organizerPassword: 'wrong' },
    });
    await app.store.create(session);

    await expectForbidden(handleEditGet(app));
  });

  test('a bare edit POST without the password is refused with a 403', async () => {
    const session = seedSession();
    const app = createApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
    await app.store.create(session);

    await expectForbidden(handleEditPlayersPost(app));
  });

  test('an edit GET with the correct password renders the edit page', async () => {
    const session = seedSession();
    const app = editApp({ params: { id: session.id } });
    await app.store.create(session);

    const response = await handleEditGet(app);

    expect(response.status).toBe(200);
  });
});
