import type { App } from '../../../app';
import { buildIcal, confirmedDateOnly, icalFilename, icalResponseHeaders } from '../../../lib/ical';
import { PostponementRules } from '../../../lib/postponement';

/**
 * The Organizer's calendar export. The edit page needs the Organizer password;
 * this export deliberately does not, so an unknown session id is the only
 * refusal (404). Calendar entries get forwarded, so the file links to the
 * Organizer team's join page (with its Player Password), never to the edit
 * page. The Postponement id alone thus yields that team's invitation token: an
 * accepted risk (ticket 42, "keep it open, with the join link"). Once Confirmed
 * the export holds the result only; the serialization lives in `buildIcal`.
 */
export const handleEditIcalGet = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const {session} = stored;
  const body = buildIcal(confirmedDateOnly(session), {
    baseUrl: app.view.baseUrl,
    locale: app.locale,
    now: new Date(new PostponementRules().now()),
    link: {kind: 'joinPage', team: session.organizerTeam},
    linkLabels: {open: app.t('ical_open_postponement')},
  });
  return new Response(body, {status: 200, headers: icalResponseHeaders(icalFilename(session.name))});
};
