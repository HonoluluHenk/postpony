import { describe, expect, test, vi } from 'vitest';
import { ClickTTError } from './errors';
import { logger } from './logger';
import { transientScrapeErrorKey } from './scrape-errors';

describe('transientScrapeErrorKey', () => {
  test('maps an upstream click-tt failure to the click-tt error message and logs the cause', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(transientScrapeErrorKey(new ClickTTError('click-tt.ch returned 403 Forbidden')))
      .toBe('scrape_error_click_tt');
    expect(warn).toHaveBeenCalledWith({message: 'click-tt.ch returned 403 Forbidden'}, 'click-tt.ch scrape failed');
    warn.mockRestore();
  });

  test('maps a transport failure (TypeError) to the unreachable message and logs the cause', () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    expect(transientScrapeErrorKey(new TypeError('fetch failed')))
      .toBe('scrape_error_unreachable');
    expect(warn).toHaveBeenCalledWith({message: 'fetch failed'}, 'click-tt.ch unreachable');
    warn.mockRestore();
  });

  test('returns undefined for a non-transient error', () => {
    expect(transientScrapeErrorKey(new Error('boom')))
      .toBeUndefined();
  });
});
