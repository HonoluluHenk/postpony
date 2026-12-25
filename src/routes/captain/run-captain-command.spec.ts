import { describe, expect, test, vi } from 'vitest';
import type { App } from '../../app';
import { createApp } from '../../lib/__test-utils__/create-app';
import { AppError, ConfirmedLockError } from '../../lib/errors';
import {
  appAsSpecCaptain,
  SPEC_PASSWORD,
  specCaptainAccess,
  WRONG_PASSWORD,
} from './__test-utils__/spec-captain';
import { type CaptainRole, runCaptainCommand } from './run-captain-command';

interface SpecExtras {
  readonly echo: string;
}

/** The spec-only role, complete. Its page shows what the renderer was given. */
const specCaptain: CaptainRole<SpecExtras> = {
  ...specCaptainAccess,
  confirmedLock: 'player_name_taken',
  render: (_app, { loaded, saved, message, extras }) =>
    `${loaded.name} > ${saved.name} | ${message ?? 'no message'} | ${extras?.echo ?? 'no extras'}`,
};

async function storedName(app: App): Promise<string | undefined> {
  return (await app.store.get('sess-1'))?.session.name;
}

describe('runCaptainCommand', () => {
  test('saves a changed Postponement once and renders it with the message and the extras', async () => {
    const app = await appAsSpecCaptain();
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await runCaptainCommand(app, specCaptain, (_rules, session) => ({
      kind: 'changed',
      session: { ...session, name: 'Changed' },
      message: 'Renamed',
      extras: { echo: 'typed' },
    }));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Loaded > Changed | Renamed | typed');
    expect(await storedName(app)).toBe('Changed');
    expect(saveSpy).toHaveBeenCalledTimes(1);
  });

  test('saves against the loaded version, so a rival change in between is a 409', async () => {
    const app = await appAsSpecCaptain();

    await expect(
      runCaptainCommand(app, specCaptain, async (_rules, session) => {
        const rival = await app.store.get('sess-1');
        if (rival) {
          await app.store.save({ ...rival.session, name: 'Rival' }, rival.loaded);
        }
        return { kind: 'changed', session: { ...session, name: 'Changed' } };
      }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await storedName(app)).toBe('Rival');
  });

  test('renders an unchanged Postponement without saving it', async () => {
    const app = await appAsSpecCaptain();
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await runCaptainCommand(app, specCaptain, (_rules, session) => ({
      kind: 'changed',
      session,
    }));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Loaded > Loaded | no message | no extras');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  test('answers a refused outcome with 400 and the loaded Postponement, saving nothing', async () => {
    const app = await appAsSpecCaptain();
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await runCaptainCommand(app, specCaptain, () => ({
      kind: 'refused',
      extras: { echo: 'typed' },
    }));

    expect(response.status).toBe(400);
    expect(await response.text()).toBe('Loaded > Loaded | no message | typed');
    expect(saveSpy).not.toHaveBeenCalled();
  });

  test('rewords the Confirmed lock into the 409 of the role and keeps it as the cause', async () => {
    const app = await appAsSpecCaptain();

    await expect(
      runCaptainCommand(app, specCaptain, (rules, session) => ({
        kind: 'changed',
        session: rules.removePlayer({ ...session, status: 'Confirmed' }, 'p-1'),
      })),
    ).rejects.toMatchObject({
      status: 409,
      message: 'Player name is already on this team',
      cause: expect.any(ConfirmedLockError),
    });
  });

  test('passes every other error through unchanged', async () => {
    const app = await appAsSpecCaptain();
    const error = new AppError('Date creation closed', 409);

    await expect(
      runCaptainCommand(app, specCaptain, () => {
        throw error;
      }),
    ).rejects.toBe(error);
  });

  test('renders the answer to a plain request instead of redirecting', async () => {
    const app = await appAsSpecCaptain({ headers: {} });

    const response = await runCaptainCommand(app, specCaptain, (_rules, session) => ({
      kind: 'changed',
      session: { ...session, name: 'Changed' },
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get('Location')).toBeNull();
    expect(await response.text()).toBe('Loaded > Changed | no message | no extras');
  });

  test('answers 404 for an unknown id without running the operation', async () => {
    const app = createApp({ params: { id: 'missing' }, queries: { specPassword: SPEC_PASSWORD } });
    const operation = vi.fn();

    await expect(runCaptainCommand(app, specCaptain, operation)).rejects.toMatchObject({
      status: 404,
      message: 'Session not found',
    });
    expect(operation).not.toHaveBeenCalled();
  });

  // Where the password is read from: open-as-captain.spec.ts.
  test.each<[string, Record<string, string>]>([
    ['missing', {}],
    ['wrong', { specPassword: 'wrong' }],
  ])('refuses a %s password without running the operation', async (_case, queries) => {
    const app = await appAsSpecCaptain({ queries });
    const operation = vi.fn();

    await expect(runCaptainCommand(app, specCaptain, operation)).rejects.toMatchObject(
      WRONG_PASSWORD,
    );
    expect(operation).not.toHaveBeenCalled();
  });
});
