import type { App } from '../../../app';
import { buildIcal, icalFilename, icalResponseHeaders } from '../../../lib/ical';
import { PostponementRules } from '../../../lib/postponement';

/**
 * Read-only calendar export for the organizer's edit page. Matches the edit
 * page's public-read model: no password is required. An unknown session id is a
 * 404; the serialization lives in `buildIcal`. Once Confirmed the export holds
 * the result only; the participants' export (shared `buildIcal`) is unchanged.
 */
export const handleEditIcalGet = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const {session} = stored;
  const exported = session.status === 'Confirmed'
                   ? {
      ...session,
      proposedDates: session.proposedDates.filter((pd) => pd.id === session.confirmedProposedDateId),
    }
                   : session;

  const body = buildIcal(exported, {
    baseUrl: app.view.baseUrl,
    locale: app.locale,
    now: new Date(new PostponementRules().now()),
    linkLabels: {open: app.t('ical_open_edit')},
  });
  return new Response(body, {status: 200, headers: icalResponseHeaders(icalFilename(session.name))});
};
