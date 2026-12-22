import type { App } from '../../../app';
import { computeClashesForSession } from '../../../lib/clash-check';
import { applyClashCheckResult, keepsVenueOccupancy } from '../../../lib/clashes';
import { requireChangesOpen } from '../../../lib/postponement';
import { type CheckNotice, failedRecheckNotice } from '../../partials/check-notice';
import { runEditCommand } from './run-edit-command';

/**
 * The Organizer's schedule re-check. Any outcome but `ok` fetched nothing, so it
 * saves nothing and is reported by the notice instead of the success status. A
 * successful one that kept Venue Occupancy counts shows both.
 */
export const handleRefreshClashesPost = (app: App): Promise<Response> => {
  let refreshed = false;
  let notice: CheckNotice | undefined;

  return runEditCommand(app, {
    apply: async (_rules, session) => {
      // A stale Voting tab must not re-check a Confirmed Postponement (spec review 1).
      requireChangesOpen(session);
      const outcome = await computeClashesForSession(session);
      if (outcome.state !== 'ok') {
        notice = failedRecheckNotice(session);
        return session;
      }
      refreshed = true;
      if (keepsVenueOccupancy(session, outcome.result)) {
        notice = 'occupancy-kept';
      }
      return applyClashCheckResult(session, outcome.result, app.clock().now());
    },
    message: () => (refreshed ? app.t('clash_check_refreshed') : undefined),
    extras: () => ({ checkNotice: notice }),
  });
};
