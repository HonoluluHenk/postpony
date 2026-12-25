import type { App } from '../../../app';
import { computeClashesForSession } from '../../../lib/clash-check';
import { applyClashCheckResult, keepsVenueOccupancy } from '../../../lib/clashes';
import { requireChangesOpen } from '../../../lib/postponement';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { type CheckNotice, failedRecheckNotice } from '../../partials/check-notice';
import { organizerCaptain } from './render-edit-partials';

/**
 * The Organizer's schedule re-check. Any outcome but `ok` fetched nothing, so it
 * saves nothing and is reported by the notice instead of the success status. A
 * successful one that kept Venue Occupancy counts shows both.
 */
export const handleRefreshClashesPost = (app: App): Promise<Response> =>
  runCaptainCommand(app, organizerCaptain, async (_rules, session) => {
    // A stale Voting tab must not re-check a Confirmed Postponement (spec review 1).
    requireChangesOpen(session);
    const outcome = await computeClashesForSession(session);
    if (outcome.state !== 'ok') {
      return { kind: 'changed', session, extras: { checkNotice: failedRecheckNotice(session) } };
    }
    const checkNotice: CheckNotice | undefined = keepsVenueOccupancy(session, outcome.result)
      ? 'occupancy-kept'
      : undefined;
    return {
      kind: 'changed',
      session: applyClashCheckResult(session, outcome.result, app.clock().now()),
      message: app.t('clash_check_refreshed'),
      extras: { checkNotice },
    };
  });
