import type { App } from '../../../app';
import { requireChangesOpen, runEditCommand } from './run-edit-command';

export const handleProposedDateVisibilityPost = (app: App): Promise<Response> => {
  const proposedDateId = app.query('proposedDateId') ?? '';
  const votable = app.query('votable') === 'true';

  return runEditCommand(app, {
    apply: (rules, session) => {
      requireChangesOpen(app, session);
      return rules.setVotable(session, proposedDateId, votable);
    },
    message: app.t(votable ? 'date_shown_message' : 'date_hidden_message'),
    alwaysRender: true,
  });
};
