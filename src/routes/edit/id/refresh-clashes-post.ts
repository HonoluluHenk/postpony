import type { App } from '../../../app';
import { runScheduleCheck } from '../../../lib/schedule-check';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

/**
 * The Organizer's Schedule Check on demand. One that fetched nothing is reported by the
 * notice instead of the success status; one that kept Venue Occupancy counts shows both.
 */
export const handleRefreshClashesPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, organizerCaptain, async (_rules, loaded) => {
    const { session, report } = await runScheduleCheck(
      loaded,
      { kind: 'organizer-recheck' },
      app.clock(),
    );
    return {
      kind: 'changed',
      session,
      ...(report.fetched ? { message: app.t('clash_check_refreshed') } : {}),
      extras: { checkNotice: report.notice },
    };
  });
