import type { TranslationKeys } from '../locales';
import { ClickTTError } from './errors';
import { logger } from './logger';

/**
 * Classifies a scraping effort that threw into the transient cases the UI can
 * surface with a retry: click-tt reported an error (ClickTTError), or the host
 * was unreachable (fetch rejects a transport failure with a TypeError). Any
 * other error is non-transient and returns undefined, so callers rethrow it.
 * Transient errors are logged here: callers swallow them into a UI message.
 */
export function transientScrapeErrorKey(err: unknown): TranslationKeys | undefined {
  if (err instanceof ClickTTError) {
    logger.warn({message: err.message}, 'click-tt.ch scrape failed');
    return 'scrape_error_click_tt';
  }
  // ponytail: Node fetch surfaces DNS/timeout/reset as TypeError ("fetch failed");
  // both classes are transient and share the retryable UX.
  if (err instanceof TypeError) {
    logger.warn({message: err.message}, 'click-tt.ch unreachable');
    return 'scrape_error_unreachable';
  }
  return undefined;
}
