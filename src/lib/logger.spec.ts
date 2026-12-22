import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildPinoLogger, consoleLogger, installLogger, logger } from './logger';

// The config mock keeps the env switchable per test so buildPinoLogger can be
// exercised in development and production without touching the real config.
const state = vi.hoisted(() => ({ env: 'production' }));

vi.mock('../config', () => ({
  default: { get: (key: string): string | undefined => (key === 'env' ? state.env : undefined) },
}));

afterEach(() => {
  state.env = 'production';
  vi.restoreAllMocks();
});

describe('consoleLogger', () => {
  it('logs one object per line, the message as `msg`, so Workers Logs indexes every field', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    consoleLogger.info({ a: 1 }, 'info-msg');
    consoleLogger.warn({ b: 2 }, 'warn-msg');
    consoleLogger.error({ c: 3 }, 'error-msg');

    expect(log).toHaveBeenCalledWith({ a: 1, msg: 'info-msg' });
    expect(warn).toHaveBeenCalledWith({ b: 2, msg: 'warn-msg' });
    expect(error).toHaveBeenCalledWith({ c: 3, msg: 'error-msg' });
  });

  it('turns an Error field into its stack, which JSON would drop', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const err = new Error('boom');
    const bare = new Error('no stack');
    delete bare.stack;

    consoleLogger.error({ err, bare, status: 500 });

    expect(error).toHaveBeenCalledWith({
      err: err.stack,
      bare: 'Error: no stack',
      status: 500,
      msg: undefined,
    });
  });
});

describe('buildPinoLogger', () => {
  it('configures debug level and a file transport in development', () => {
    const instance = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const pino = vi.fn(() => instance);
    state.env = 'development';

    const built = buildPinoLogger({ default: pino as never });

    expect(pino).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'debug',
        transport: { target: 'pino/file', options: { destination: 1 } },
      }),
    );
    expect(built).toBe(instance);
  });

  it('configures info level without a transport outside development', () => {
    const instance = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const pino = vi.fn(() => instance);
    state.env = 'production';

    const built = buildPinoLogger({ default: pino as never });

    expect(pino).toHaveBeenCalledWith({ level: 'info' });
    expect(built).toBe(instance);
  });
});

describe('logger', () => {
  it('delegates info/warn/error to the installed logger', () => {
    const backend = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    installLogger(backend);

    logger.info({ a: 1 }, 'hi');
    logger.warn({ a: 1 }, 'warn');
    logger.error({ a: 1 }, 'err');

    expect(backend.info).toHaveBeenCalledWith({ a: 1 }, 'hi');
    expect(backend.warn).toHaveBeenCalledWith({ a: 1 }, 'warn');
    expect(backend.error).toHaveBeenCalledWith({ a: 1 }, 'err');
  });

  it('uses the console logger until pino resolves', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    installLogger(consoleLogger);

    logger.info({ a: 1 }, 'hi');

    expect(log).toHaveBeenCalledWith({ a: 1, msg: 'hi' });
  });
});
describe('logger backend at module load', () => {
  afterEach(() => {
    vi.doUnmock('pino');
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  /** Loads a fresh copy of the module with `pino` replaced by `factory`, after its import has settled. */
  async function loadFresh(
    factory: () => Record<string, unknown>,
  ): Promise<typeof import('./logger')> {
    // The top-level import of ./logger started its own `import('pino')`. Vitest
    // checks the mocks again after fetching a module, so if that import is still
    // in flight (slow machine) it would pick up the doMock below.
    await vi.dynamicImportSettled();
    vi.resetModules();
    vi.doMock('pino', factory);
    const mod = await import('./logger');
    await vi.dynamicImportSettled();
    return mod;
  }

  it('never loads pino on Cloudflare Workers and keeps logging to the console', async () => {
    vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' });
    const pino = vi.fn();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const fresh = await loadFresh(() => ({ default: pino }));
    fresh.logger.info({ a: 1 }, 'hi');

    expect(pino).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith({ a: 1, msg: 'hi' });
  });

  it('keeps logging to the console when pino fails to load', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const fresh = await loadFresh(() => {
      throw new Error('pino unavailable');
    });
    fresh.logger.info({ a: 1 }, 'hi');

    expect(log).toHaveBeenCalledWith({ a: 1, msg: 'hi' });
  });
});
