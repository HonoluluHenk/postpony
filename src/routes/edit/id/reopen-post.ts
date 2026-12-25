import type { App } from '../../../app';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

export const handleReopenPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, organizerCaptain, (rules, session) => ({
    kind: 'changed',
    session: rules.reopen(session),
    message: app.t('postponement_reopened'),
  }));
