import type { App } from '../../../app';
import { isDateClashing } from '../../../lib/clashes';
import type { Postponement } from '../../../lib/models';
import { runEditCommand } from './run-edit-command';
import { renderEditPartials } from './render-edit-partials';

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
  let didConfirmDate = false;

  return runEditCommand(app, {
    apply: (rules, session) => {
      const updated = rules.confirmDate(session, proposedDateId);
      didConfirmDate = updated !== session;
      if (!didConfirmDate && !app.isPartial) {
        return app.html(
          renderEditPartials(app, session, { statusMessage: app.t('confirm_not_accepted') }),
        );
      }
      return updated;
    },
    // One polite announcement per action. `confirmDate` is a no-op (returns the
    // session unchanged) for ineligible dates or an already-confirmed session;
    // announce that outcome instead of a false "confirmed".
    message: (updated) => {
      if (!didConfirmDate) {
        return app.t('confirm_not_accepted');
      }
      return confirmedDateHasClashes(updated)
        ? app.t('clash_check_confirm_warning')
        : app.t('date_confirmed');
    },
    extras: (updated) =>
      didConfirmDate && confirmedDateHasClashes(updated) ? { confirmClashWarning: true } : {},
  });
};
