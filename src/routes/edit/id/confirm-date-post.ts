import type { App } from '../../../app';
import { isDateClashing } from '../../../lib/clashes';
import type { Postponement } from '../../../lib/models';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

/**
 * Whether the date the session is confirmed on carries a Clash. Judged from
 * `confirmedProposedDateId` (the locked history), not the submitted query, so a
 * stale parameter never changes the announcement.
 */
function confirmedDateHasClashes(session: Postponement): boolean {
  const confirmedDate = session.proposedDates.find(
    (pd) => pd.id === session.confirmedProposedDateId,
  );
  return isDateClashing(confirmedDate?.clashes);
}

export const handleConfirmDatePost = (app: App): Promise<Response> => {
  const proposedDateId = app.query('proposedDateId') ?? '';

  return runCaptainCommand(app, organizerCaptain, (rules, session) => {
    const confirmed = rules.confirmDate(session, proposedDateId);
    // `confirmDate` is a no-op (returns the session unchanged) for ineligible dates or an
    // already-confirmed session; announce that outcome instead of a false "confirmed".
    if (confirmed === session) {
      return { kind: 'changed', session, message: app.t('confirm_not_accepted') };
    }
    if (confirmedDateHasClashes(confirmed)) {
      return {
        kind: 'changed',
        session: confirmed,
        message: app.t('clash_check_confirm_warning'),
        extras: { confirmClashWarning: true },
      };
    }
    return { kind: 'changed', session: confirmed, message: app.t('date_confirmed') };
  });
};
