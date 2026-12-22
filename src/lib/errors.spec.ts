import { describe, expect, it } from 'vitest';
import {
  AppError,
  ClickTTError,
  ClickTTTimeoutError,
  ConflictError,
  InternalError,
  StateError,
} from './errors';

describe('AppError', () => {
  it('uses the default 400 status and names itself', () => {
    const err = new AppError('bad request');
    expect(err.message).toBe('bad request');
    expect(err.status).toBe(400);
    expect(err.name).toBe('AppError');
    expect(err).toBeInstanceOf(Error);
  });

  it('honours an explicit status', () => {
    const err = new AppError('custom', 422);
    expect(err.status).toBe(422);
  });

  it('keeps a passed cause', () => {
    const cause = new Error('root');
    expect(new AppError('custom', 422, { cause }).cause).toBe(cause);
  });
});

describe('InternalError', () => {
  it('defaults the message to "Internal Server Error" and pins the 500 status', () => {
    const err = new InternalError();
    expect(err.message).toBe('Internal Server Error');
    expect(err.status).toBe(500);
    expect(err.name).toBe('InternalError');
  });

  it('keeps a custom message', () => {
    expect(new InternalError('boom').message).toBe('boom');
  });
});

describe('StateError', () => {
  it('uses the default 404 status', () => {
    const err = new StateError('not found');
    expect(err.status).toBe(404);
    expect(err.name).toBe('StateError');
  });

  it('honours an explicit status', () => {
    expect(new StateError('gone', 410).status).toBe(410);
  });
});

describe('ClickTTError', () => {
  it('carries the message and its own name', () => {
    const err = new ClickTTError('scrape failed');
    expect(err.message).toBe('scrape failed');
    expect(err.status).toBe(200);
    expect(err.name).toBe('ClickTTError');
  });

  it('is an AppError', () => {
    expect(new ClickTTError('x')).toBeInstanceOf(AppError);
  });

  it('keeps a passed cause', () => {
    const cause = new Error('root');
    expect(new ClickTTError('x', { cause }).cause).toBe(cause);
  });
});

describe('ClickTTTimeoutError', () => {
  it('is a ClickTTError that names the URL and the limit and keeps the cause', () => {
    const cause = new Error('aborted');
    const err = new ClickTTTimeoutError('https://www.click-tt.ch/x', 10_000, { cause });
    expect(err).toBeInstanceOf(ClickTTError);
    expect(err).toMatchObject({
      name: 'ClickTTTimeoutError',
      message: 'click-tt.ch did not answer within 10000 ms on url https://www.click-tt.ch/x',
      url: 'https://www.click-tt.ch/x',
      limitMs: 10_000,
      cause,
    });
  });
});

describe('ConflictError', () => {
  it('is an AppError pinned to the 409 status', () => {
    const err = new ConflictError('draw my JSON');
    expect(err).toBeInstanceOf(AppError);
    expect(err.status).toBe(409);
    expect(err.name).toBe('ConflictError');
  });

  it('defaults the message to a retry hint', () => {
    expect(new ConflictError().message).toBe('Concurrent change; reload and retry');
  });
});
