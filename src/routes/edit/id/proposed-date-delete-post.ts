import type { App } from '../../../app';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

export const handleProposedDateDeletePost = (app: App): Promise<Response> =>
  runCaptainCommand(app, organizerCaptain, (rules, session) => ({
    kind: 'changed',
    session: rules.deleteProposedDate(session, app.query('proposedDateId') ?? ''),
    message: app.t('proposed_date_deleted'),
  }));
