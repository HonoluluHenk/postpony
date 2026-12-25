import type { App } from '../../app';
import { swissWallClockIso } from '../../lib/clock';
import { planningWindowOf } from '../../lib/league-rules';
import type { Postponement } from '../../lib/models';
import {
  confirmedDate,
  opponentTeam,
  PostponementRules,
  storedTeamName,
  teamRoster,
} from '../../lib/postponement';
import { formatProposedDateDisplay } from '../../lib/temporal-utils';
import type { AppLocale } from '../../locales';
import { captainPassword } from '../captain/open-as-captain';
import type { CaptainRole } from '../captain/run-captain-command';
import { datePartsLine } from '../edit/id/proposed-dates-section';
import { SiteTitle } from '../layouts/main';
import { ErrorContainer } from '../partials/error-container';
import { HxPartial } from '../partials/hx-partial';
import { currentSortParam, type DateSort } from '../partials/sort-control';
import { StatusAnnouncementPartial } from '../partials/status-announcement';
import {
  OpponentHead,
  opponentHeadingTitle,
  OpponentPage,
  type OpponentPageProps,
  OpponentView,
  type OpponentViewData,
  OpponentWorkflowInstructions,
} from './opponent';

/** What a change can add to the Opponent Captain's page: a field error with the typed name, or a notice. */
type OpponentExtras = Partial<
  Pick<OpponentPageProps, 'playerName' | 'playerError' | 'checkNotice' | 'globalError'>
>;

/** The Opponent Captain: the opponentCaptain password, scoped to the opponent team. */
export const opponentCaptain: CaptainRole<OpponentExtras> = {
  passwordParam: 'opponentCaptainPassword',
  passwordHash: (session) => session.opponentCaptainPasswordHash,
  wrongPassword: 'invalid_opponent_captain_password',
  confirmedLock: 'opponent_confirmed_changes_closed',
  render: (app, { saved, message, extras }) =>
    renderOpponent(app, saved, {
      ...extras,
      statusMessage: message,
    }),
};

/**
 * Shapes the opponent-captain scope from the session: the opponent team name and roster,
 * and per votable date the opponent team's tally plus the opponent-votable/accepted flags.
 * Each date also carries its ISO range (for the four-part date cell) and both
 * teams' Clashes: click-tt schedules are public (ADR-0026, dated note).
 * In Confirmed it adds the opponent team's votes on the confirmed date by name.
 */
export function buildOpponentViewData(
  session: Postponement,
  locale: AppLocale,
  sort: DateSort = 'date',
): OpponentViewData {
  const rules = new PostponementRules();
  const team = opponentTeam(session);
  const opponentTeamName = storedTeamName(session, team) ?? '';
  const confirmed = confirmedDate(session);
  const checkedAt = session.checkTimes[team];

  const dates = rules.votableDates(session).map((pd) => {
    const counts = rules.tallyFor(session, pd, team);
    return {
      id: pd.id,
      display: formatProposedDateDisplay(pd.dateTimeRange.start, locale),
      dateTimeRange: pd.dateTimeRange,
      clashes: pd.clashes,
      opponentVotable: pd.opponentVotable,
      accepted: pd.accepted,
      yes: counts.yes,
      no: counts.no,
      ifNecessary: counts.ifNecessary,
    };
  });

  return {
    opponentTeamName,
    players: teamRoster(session, team),
    dates,
    confirmedDateVotes: confirmed
      ? rules.ownTeamResults(session, team).find((result) => result.dateId === confirmed.id)
      : undefined,
    sort,
    availabilityBands: rules
      .availabilityRanking(session, team)
      .map((group) => ({ kind: group.kind, ids: group.dates.map((date) => date.id) })),
    refreshCheckable:
      (team === 'home' ? session.homeTeamIdentity : session.guestTeamIdentity) !== undefined,
    lastChecked:
      checkedAt === undefined ? undefined : datePartsLine(swissWallClockIso(checkedAt), locale),
  };
}

/**
 * Renders the opponent view for an HTMX request: the swap target's own element
 * (`#opponent-view`) plus the regions around it as partials. Their targets live
 * outside the view, so replacing it never destroys them.
 */
export function renderOpponent(
  app: App,
  session: Postponement,
  extra: OpponentExtras & Pick<OpponentPageProps, 'statusMessage'> = {},
): string {
  const props: OpponentPageProps = {
    ...app.view,
    ...buildOpponentViewData(session, app.locale, currentSortParam(app)),
    ...extra,
    session,
    planningWindowEnded: planningWindowOf(session, app.clock().today()).ended,
    title: app.t('opponent_title'),
    opponentCaptainPassword: captainPassword(app, opponentCaptain),
  };
  // A plain (non-HTMX) request still gets the full page; only the HTMX partial
  // is scoped to the view so the swap target matches the response root.
  if (!app.isPartial) {
    return app.render(<OpponentPage {...props} />);
  }
  return app.render(
    <>
      <HxPartial target="error-container">
        <ErrorContainer globalError={extra.globalError} />
      </HxPartial>
      <HxPartial target="site-title">
        <SiteTitle headingTitle={opponentHeadingTitle(props)} />
      </HxPartial>
      <HxPartial target="opponent-head">
        <OpponentHead {...props} />
      </HxPartial>
      <HxPartial target="opponent-workflow">
        <OpponentWorkflowInstructions session={session} t={props.t} />
      </HxPartial>
      <StatusAnnouncementPartial message={extra.statusMessage} />
      <OpponentView {...props} />
    </>,
  );
}
