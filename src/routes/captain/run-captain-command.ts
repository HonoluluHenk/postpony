import type { App } from '../../app';
import { ConfirmedLockError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { PostponementRules } from '../../lib/postponement';
import type { TranslationKeys } from '../../locales';
import { type CaptainAccess, openAsCaptain } from './open-as-captain';

/** What a role's renderer gets to answer a command with. */
export interface CaptainAnswer<Extras> {
  readonly loaded: Postponement;
  /** The Postponement to show; the very `loaded` one when nothing changed. */
  readonly saved: Postponement;
  /** The one polite announcement of the action. */
  readonly message: string | undefined;
  readonly extras: Extras | undefined;
}

/** One captain role: how it gets in, how its page words the Confirmed lock and how it renders. */
export interface CaptainRole<Extras> extends CaptainAccess {
  /** The wording of the 409 for a change the Confirmed lock forbids. */
  readonly confirmedLock: TranslationKeys;
  /** The partial for an HTMX request, the full page for a plain one. */
  readonly render: (app: App, answer: CaptainAnswer<Extras>) => string;
}

export type CaptainOutcome<Extras> =
  | {
      readonly kind: 'changed';
      /** Saved unless it is the very Postponement that was loaded. */
      readonly session: Postponement;
      readonly message?: string;
      readonly extras?: Extras;
    }
  | {
      /** Nothing is saved; the extras carry the field errors and what was typed. */
      readonly kind: 'refused';
      readonly extras: Extras;
    };

type CaptainOperation<Extras> = (
  rules: PostponementRules,
  session: Postponement,
) => Promise<CaptainOutcome<Extras>> | CaptainOutcome<Extras>;

/**
 * Every captain POST: open the Postponement as the role, run one operation, save when
 * it changed something, answer with the role's page (400 when the operation refused).
 */
export async function runCaptainCommand<Extras>(
  app: App,
  role: CaptainRole<Extras>,
  operation: CaptainOperation<NoInfer<Extras>>,
): Promise<Response> {
  const { session: loaded, loaded: version } = await openAsCaptain(app, role);
  const outcome = await runOperation(app, role, operation, loaded);

  switch (outcome.kind) {
    case 'changed': {
      const { session: saved, message, extras } = outcome;
      if (saved !== loaded) {
        await app.store.save(saved, version);
      }
      return app.html(role.render(app, { loaded, saved, message, extras }));
    }
    case 'refused': {
      const { extras } = outcome;
      return app.html(role.render(app, { loaded, saved: loaded, message: undefined, extras }), {
        status: 400,
      });
    }
  }
}

/** Rewords the domain's Confirmed lock for the role's page; every other error passes through. */
async function runOperation<Extras>(
  app: App,
  role: CaptainRole<Extras>,
  operation: CaptainOperation<Extras>,
  session: Postponement,
): Promise<CaptainOutcome<Extras>> {
  try {
    return await operation(new PostponementRules(), session);
  } catch (err) {
    if (err instanceof ConfirmedLockError) {
      app.failure(app.t(role.confirmedLock), 409);
    }
    throw err;
  }
}
