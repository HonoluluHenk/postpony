import type { App } from '../../../app';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

export const handleProposedDateVisibilityPost = (app: App): Promise<Response> => {
  const proposedDateId = app.query('proposedDateId') ?? '';
  const votable = app.query('votable') === 'true';

  return runCaptainCommand(app, organizerCaptain, (rules, session) => ({
    kind: 'changed',
    session: rules.setVotable(session, proposedDateId, votable),
    message: app.t(votable ? 'date_shown_message' : 'date_hidden_message'),
  }));
};
