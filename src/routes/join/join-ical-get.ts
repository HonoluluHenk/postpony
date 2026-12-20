import type { App } from '../../app';
import {
  buildIcal,
  type IcalBuildOptions,
  icalFilename,
  icalResponseHeaders,
} from '../../lib/ical';
import type { Team } from '../../lib/models';
import { PostponementRules } from '../../lib/postponement';
import { requireSessionAndToken, requireTeam } from './join-utils';

/**
 * Read-only calendar export for the participant's vote page. Guarded by the
 * invitation token only — no `playerId` is required, because a calendar file is
 * not sensitive and invite links are already shared widely. A bad token is a
 * 403, an unknown session id a 404, and an invalid team a 400.
 *
 * Outside Confirmed the file holds every votable date and links to the team's
 * poll, with per-date Vote links. An optional `playerId` that identifies a
 * Participant on this team personalizes every embedded link; a missing or stale
 * id degrades silently to an unpersonalized file so an old subscription keeps
 * producing a usable calendar.
 *
 * Once Confirmed the file is the result the Confirmed view offers: the
 * confirmed date alone, linking to the team's join page, without Vote links.
 * Never a link to the password-protected edit page.
 */
export const handleJoinIcalGet = async (app: App): Promise<Response> => {
  const team = requireTeam(app);
  const { session, token } = await requireSessionAndToken(app, team);

  const playerId = app.query('playerId') ?? '';
  const knownPlayer = session.players.some((p) => p.id === playerId && p.teamId === team);

  const links =
    session.status === 'Confirmed'
      ? resultLinkOptions(app, team)
      : pollLinkOptions(app, team, token, knownPlayer ? playerId : undefined);
  const body = buildIcal(session, {
    baseUrl: app.view.baseUrl,
    locale: app.locale,
    now: new Date(new PostponementRules().now()),
    ...links,
  });
  return new Response(body, {
    status: 200,
    headers: icalResponseHeaders(icalFilename(session.name)),
  });
};

type IcalLinkOptions = Pick<IcalBuildOptions, 'link' | 'linkLabels'>;

function resultLinkOptions(app: App, team: Team): IcalLinkOptions {
  return {
    link: { kind: 'joinPage', team },
    linkLabels: { open: app.t('ical_open_postponement') },
  };
}

function pollLinkOptions(
  app: App,
  team: Team,
  token: string,
  playerId: string | undefined,
): IcalLinkOptions {
  return {
    link: {
      kind: 'poll',
      team,
      token,
      playerId,
      labels: {
        action: app.t('vote_action_label'),
        yes: app.t('vote_yes'),
        no: app.t('vote_no'),
        ifNecessary: app.t('vote_if_necessary'),
      },
    },
    linkLabels: {
      open: app.t('ical_open_poll'),
      yes: app.t('ical_vote_yes'),
      ifNecessary: app.t('ical_vote_if_necessary'),
      no: app.t('ical_vote_no'),
    },
  };
}
