import type { App } from '../../../app';
import type { Postponement } from '../../../lib/models';
import { ConfirmedLockError } from '../../../lib/errors';
import { PostponementRules } from '../../../lib/postponement';
import { captainPassword, openAsCaptain } from '../../captain/open-as-captain';
import { type EditPartialExtras, organizerCaptain } from './render-edit-partials';

/** A value computed up front, or derived from the session the command saved. */
type Derived<T> = T | ((updated: Postponement) => T);

export interface EditCommand {
  /**
   * The one rule operation for this mutation. Returning a `Response` is the
   * escape hatch for branches the pipeline must not touch (validation 400s and
   * no-save renders); those responses are returned verbatim.
   */
  apply: (
    rules: PostponementRules,
    session: Postponement,
  ) => Promise<Postponement | Response> | Postponement | Response;
  /** Polite outcome announcement; a function sees the updated session. */
  message?: Derived<string | undefined>;
  /** Extra fields for the re-rendered page/partial. */
  extras?: Derived<EditPartialExtras>;
  /** Override for the non-partial redirect target. */
  redirectTo?: string;
  /**
   * Render even without an HTMX request. The visibility toggle is the only edit
   * POST that answers a plain request with the full page rather than a redirect.
   */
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
 * The pipeline proposing dates still runs on; every other captain POST runs on
 * `runCaptainCommand`. It opens the Postponement as the Organizer, runs one rule
 * operation, saves only when it changed, then renders the HTMX partial or redirects
 * to the edit page.
 */
export async function runEditCommand(app: App, command: EditCommand): Promise<Response> {
  const id = app.requireParam('id');
  const { session, loaded } = await openAsCaptain(app, organizerCaptain);

  const updated = await applyCommand(app, command, session);
  if (updated instanceof Response) {
    return updated;
  }
  if (updated !== session) {
    await app.store.save(updated, loaded);
  }

  if (app.isPartial || command.alwaysRender === true) {
    const message = resolveDerived(command.message, updated);
    const extras = resolveDerived(command.extras, updated) ?? {};
    return app.html(
      organizerCaptain.render(app, { loaded: session, saved: updated, message, extras }),
    );
  }

  return app.redirect(
    command.redirectTo ?? `/edit/${id}?organizerPassword=${captainPassword(app, organizerCaptain)}`,
  );
}

/** Runs the command's rule operation, rewording the domain's Confirmed lock for the Organizer page. */
async function applyCommand(
  app: App,
  command: EditCommand,
  session: Postponement,
): Promise<Postponement | Response> {
  try {
    return await command.apply(new PostponementRules(), session);
  } catch (err) {
    if (err instanceof ConfirmedLockError) {
      app.failure(app.t('confirmed_changes_closed'), 409);
    }
    throw err;
  }
}
