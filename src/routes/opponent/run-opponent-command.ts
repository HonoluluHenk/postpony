import type { App } from '../../app';
import { ConfirmedLockError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { PostponementRules } from '../../lib/postponement';
import type { OpponentPageProps } from './opponent';
import { opponentPasswordFromRequest, requireOpponentCaptain } from './opponent-utils';
import { renderOpponent } from './render-opponent';

/** A value computed up front, or derived from the session the command saved. */
type Derived<T> = T | ((updated: Postponement) => T);

export interface OpponentCommand {
  /**
   * The one rule operation for this mutation. Returning a `Response` is the
   * escape hatch for branches the pipeline must not touch (validation 400s).
   */
  apply: (
    rules: PostponementRules,
    session: Postponement,
  ) => Promise<Postponement | Response> | Postponement | Response;
  /** Polite outcome announcement; a function sees the updated session. */
  message?: Derived<string | undefined>;
  /** Extra fields for the re-rendered page/partial. */
  extras?: Derived<Partial<Pick<OpponentPageProps, 'playerName' | 'playerError' | 'refreshError'>>>;
  /** Override for the non-partial redirect target. */
  redirectTo?: string;
  /** Render even without an HTMX request (the votable/accepted toggles). */
  alwaysRender?: boolean;
}

function resolveDerived<T>(value: Derived<T> | undefined, updated: Postponement): T | undefined {
  if (value === undefined) {
    return undefined;
  }
  return isDerivation(value) ? value(updated) : value;
}

// The `Derived` values in use (strings, props objects) are never functions themselves.
function isDerivation<T>(value: Derived<T>): value is (updated: Postponement) => T {
  return typeof value === 'function';
}

/**
 * The single opponent-POST pipeline: load the Postponement, guard the missing session,
 * verify the opponent-captain password, run one rule operation, save only when it
 * changed, then render the HTMX partial or redirect to the opponent page.
 */
export async function runOpponentCommand(app: App, command: OpponentCommand): Promise<Response> {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const { session, version } = stored;
  await requireOpponentCaptain(app, session);

  const updated = await applyCommand(app, command, session);
  if (updated instanceof Response) {
    return updated;
  }
  if (updated !== session) {
    await app.store.save(updated, version);
  }

  if (app.isPartial || command.alwaysRender === true) {
    const message = resolveDerived(command.message, updated);
    const extras = resolveDerived(command.extras, updated) ?? {};
    return app.html(
      renderOpponent(app, updated, {
        ...extras,
        ...(message === undefined ? {} : { statusMessage: message }),
      }),
    );
  }

  return app.redirect(
    command.redirectTo
      ?? `/opponent/${id}?opponentCaptainPassword=${opponentPasswordFromRequest(app)}`,
  );
}

/** Runs the command's rule operation, rewording the domain's Confirmed lock for the Opponent Captain page. */
async function applyCommand(
  app: App,
  command: OpponentCommand,
  session: Postponement,
): Promise<Postponement | Response> {
  try {
    return await command.apply(new PostponementRules(), session);
  } catch (err) {
    if (err instanceof ConfirmedLockError) {
      app.failure(app.t('opponent_confirmed_changes_closed'), 409);
    }
    throw err;
  }
}
