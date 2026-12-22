import type { App } from '../../app';
import { computeOwnSideCheck } from '../../lib/clash-check';
import { mergeOwnSideClashes, withVenueOccupancy } from '../../lib/clashes';
import { opponentTeam, requireChangesOpen } from '../../lib/postponement';
import { type FailedRecheckNotice, failedRecheckNotice } from '../partials/check-notice';
import { runOpponentCommand } from './run-opponent-command';

/**
 * The opponent captain's schedule re-check: scrapes only the opponent side's
 * schedule and merges the fresh lines into the shared snapshot, preserving
 * the organizer side's stored lines byte-identical and never touching the
 * symmetric votable switch. Refused (409) while Confirmed. Venue Occupancy is replaced only when the home
 * side's re-fetch succeeds; otherwise the previous snapshot is preserved. A
 * failed check saves nothing: the previous snapshot keeps rendering, and an
 * alert says that the check failed.
 */
export const handleOpponentRefreshPost = (app: App): Promise<Response> => {
  let notice: FailedRecheckNotice | undefined;

  return runOpponentCommand(app, {
    apply: async (_rules, session) => {
      // A stale Voting tab must not re-check a Confirmed Postponement (same lock as the Organizer's re-check).
      requireChangesOpen(session);
      const side = opponentTeam(session);
      const result = await computeOwnSideCheck(session, side);
      if (result === undefined) {
        notice = failedRecheckNotice(session);
        return session;
      }
      const checkedAt = app.clock().now();
      const merged = mergeOwnSideClashes(session, side, result.schedule, checkedAt);
      const occupancy = result.venueOccupancy;
      if (occupancy === undefined) {
        return merged;
      }
      return withVenueOccupancy(merged, occupancy, checkedAt);
    },
    message: () => (notice === undefined ? app.t('clash_check_refreshed') : undefined),
    extras: () => ({ checkNotice: notice }),
  });
};
