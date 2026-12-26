import type { App } from '../../app';
import type { Postponement } from '../../lib/models';
import {
  type CheckNotice,
  clickTtSchedules,
  runScheduleCheck,
  type ScheduleCheckReason,
} from '../../lib/schedule-check';
import type { CaptainOutcome } from './run-captain-command';

type RecheckReason = Exclude<ScheduleCheckReason, { readonly kind: 'dates-proposed' }>;

/**
 * A captain's Schedule Check on demand, for either role. One that fetched nothing is
 * reported by the notice instead of the success status; one that kept Venue Occupancy
 * counts may show both.
 */
export async function recheckSchedule(
  app: App,
  loaded: Postponement,
  reason: RecheckReason,
): Promise<CaptainOutcome<{ readonly checkNotice: CheckNotice | undefined }>> {
  const { session, report } = await runScheduleCheck(
    loaded,
    reason,
    app.clock(),
    clickTtSchedules(app.clickTT),
  );
  return {
    kind: 'changed',
    session,
    ...(report.fetched ? { message: app.t('clash_check_refreshed') } : {}),
    extras: { checkNotice: report.notice },
  };
}
