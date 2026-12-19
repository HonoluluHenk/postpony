import type { App } from '../../../app';
import { requireChangesOpen, runEditCommand } from './run-edit-command';

export const handleProposedDateDeletePost = (app: App): Promise<Response> =>
  runEditCommand(app, {
    apply: (rules, session) => {
      requireChangesOpen(app, session);
      return rules.deleteProposedDate(session, app.query('proposedDateId') ?? '');
    },
    message: app.t('proposed_date_deleted'),
  });
