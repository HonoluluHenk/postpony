import type { App } from '../../app';
import { comparePassword } from '../../lib/crypto-utils';
import type { Postponement } from '../../lib/models';
import type { StoredSession } from '../../lib/session-store';
import type { TranslationKeys } from '../../locales';

/** How one captain role gets in: which Captain Password it needs and how a wrong one is refused. */
export interface CaptainAccess {
  /** The query parameter that carries the Captain Password. */
  readonly passwordParam: string;
  readonly passwordHash: (session: Postponement) => string;
  /** The wording of the 403. */
  readonly wrongPassword: TranslationKeys;
}

/**
 * The Captain Password of a request. Its own query parameter wins, even when empty.
 * HTMX requests may post to URLs without it: then the page URL that HTMX forwards is
 * read. No password anywhere, or an unreadable page URL, is the empty string.
 */
export function captainPassword(
  app: App,
  { passwordParam }: Pick<CaptainAccess, 'passwordParam'>,
): string {
  const query = app.query(passwordParam);
  if (query !== undefined) {
    return query;
  }
  try {
    return new URL(app.currentUrl()).searchParams.get(passwordParam) ?? '';
  } catch {
    return '';
  }
}

/**
 * Opens the requested Postponement as a captain, with the loaded version a save needs.
 * An unknown id is a 404, a missing or wrong Captain Password a 403.
 */
export async function openAsCaptain(app: App, role: CaptainAccess): Promise<StoredSession> {
  const stored = await app.store.get(app.requireParam('id'));
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  if (!(await comparePassword(captainPassword(app, role), role.passwordHash(stored.session)))) {
    app.failure(app.t(role.wrongPassword), 403);
  }
  return stored;
}
