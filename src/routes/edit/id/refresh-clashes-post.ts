import type { App } from '../../../app';
import { recheckSchedule } from '../../captain/recheck-schedule';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

/** The Organizer's Schedule Check on demand: both teams and the home club. */
export const handleRefreshClashesPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, organizerCaptain, (_rules, session) =>
    recheckSchedule(app, session, { kind: 'organizer-recheck' }),
  );
