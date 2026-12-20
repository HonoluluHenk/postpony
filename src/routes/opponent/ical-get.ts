import type { App } from '../../app';
import { buildIcal, confirmedDateOnly, icalFilename, icalResponseHeaders } from '../../lib/ical';
import { confirmedDate, opponentTeam, PostponementRules } from '../../lib/postponement';
import { requireOpponentCaptain } from './opponent-utils';

/**
 * The Opponent Captain's calendar export of the result: guarded like the page
 * (unknown id 404, missing or wrong password 403), holding only the confirmed
 * date. The page links here in Confirmed only; outside it the route refuses.
 *
 * Calendar entries get forwarded, so the link inside the file leads to the
 * Opponent Captain's team's join page, never to this password-protected page.
 */
export const handleOpponentIcalGet = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const {session} = stored;
  await requireOpponentCaptain(app, session);
  // The page's condition for the link: a confirmed date that is still offered.
  if (!confirmedDate(session)?.votable) {
    app.notFound(app.t('calendar_export_needs_confirmed'));
  }

  const body = buildIcal(confirmedDateOnly(session), {
    baseUrl: app.view.baseUrl,
    locale: app.locale,
    now: new Date(new PostponementRules().now()),
    link: {kind: 'joinPage', team: opponentTeam(session)},
    linkLabels: {open: app.t('ical_open_postponement')},
  });
  return new Response(body, {status: 200, headers: icalResponseHeaders(icalFilename(session.name))});
};
