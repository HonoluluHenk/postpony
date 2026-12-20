import { afterEach, describe, expect, test, vi } from 'vitest';
import { ClickTTError } from './errors';
import { logger } from './logger';
import { logScrapeFailure, transientScrapeErrorKey } from './scrape-errors';

describe('transientScrapeErrorKey', () => {
  test('maps an upstream click-tt failure to the click-tt error message', () => {
    expect(transientScrapeErrorKey(new ClickTTError('click-tt.ch returned 503'))).toBe(
      'scrape_error_click_tt',
    );
  });

  test('maps a transport failure (TypeError) to the unreachable message', () => {
    expect(transientScrapeErrorKey(new TypeError('fetch failed'))).toBe('scrape_error_unreachable');
  });

  test('returns undefined for a non-transient error', () => {
    expect(transientScrapeErrorKey(new Error('boom'))).toBeUndefined();
  });
});

describe('logScrapeFailure', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('warns a transient failure with its inputs and cause', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const err = new TypeError('fetch failed', {
      cause: new Error('getaddrinfo ENOTFOUND www.click-tt.ch'),
    });

    logScrapeFailure(err, 'Clash check', { sessionId: 's1' });

    expect(warn).toHaveBeenCalledWith(
      {
        sessionId: 's1',
        error: 'fetch failed',
        cause: 'Error: getaddrinfo ENOTFOUND www.click-tt.ch',
      },
      'Clash check failed',
    );
  });

  test('logs a non-transient failure as an error with its stack', () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const err = new RangeError('bad index');

    logScrapeFailure(err, 'Own-side re-check', { side: 'home' });

    expect(error).toHaveBeenCalledWith(
      { side: 'home', error: 'bad index', cause: undefined, stack: err.stack },
      'Own-side re-check failed',
    );
  });

  test('logs a thrown non-Error by its string form', () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    logScrapeFailure('boom', 'Scrape step', {});

    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'boom' }),
      'Scrape step failed',
    );
  });
});
