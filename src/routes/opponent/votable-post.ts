import type { App } from '../../app';
import { runCaptainCommand } from '../captain/run-captain-command';
import { opponentCaptain } from './render-opponent';

export const handleOpponentVotablePost = (app: App): Promise<Response> => {
  const proposedDateId = app.query('proposedDateId') ?? '';
  const opponentVotable = app.query('opponentVotable') === 'true';

  return runCaptainCommand(app, opponentCaptain, (rules, session) => ({
    kind: 'changed',
    session: rules.setOpponentVotable(session, proposedDateId, opponentVotable),
    message: app.t(opponentVotable ? 'opponent_votable_enabled' : 'opponent_votable_disabled'),
  }));
};
