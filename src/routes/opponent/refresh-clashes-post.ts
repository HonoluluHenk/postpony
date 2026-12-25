import type { App } from '../../app';
import { runScheduleCheck } from '../../lib/schedule-check';
import { runCaptainCommand } from '../captain/run-captain-command';
import { opponentCaptain } from './render-opponent';

/**
 * The Opponent Captain's Schedule Check on demand, own side only (ADR-0026). One that
 * fetched nothing is reported by the notice instead of the success status.
 */
export const handleOpponentRefreshPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, opponentCaptain, async (_rules, loaded) => {
    const { session, report } = await runScheduleCheck(
      loaded,
      { kind: 'opponent-recheck' },
      app.clock(),
    );
    return {
      kind: 'changed',
      session,
      ...(report.fetched ? { message: app.t('clash_check_refreshed') } : {}),
      extras: { checkNotice: report.notice },
    };
  });
