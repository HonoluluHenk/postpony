import type { App } from '../../app';
import type { Clash } from '../../lib/clashes';
import { swissWallClockIso } from '../../lib/clock';
import type { Postponement } from '../../lib/models';
import {
  confirmedDate,
  opponentTeam,
  PostponementRules,
  storedTeamName,
} from '../../lib/postponement';
import { formatProposedDateDisplay } from '../../lib/temporal-utils';
import type { AppLocale } from '../../locales';
import { datePartsLine } from '../edit/id/proposed-dates-section';
import { planningWindowOf } from '../edit/id/render-edit-partials';
import { SiteTitle } from '../layouts/main';
import { ErrorContainer } from '../partials/error-container';
import { currentSortParam, type DateSort } from '../partials/sort-control';
import { StatusAnnouncement } from '../partials/status-announcement';
import {
  OpponentHead,
  opponentHeadingTitle,
  OpponentPage,
  type OpponentPageProps,
  OpponentView,
  type OpponentViewData,
  OpponentWorkflowInstructions,
} from './opponent';
import { opponentPasswordFromRequest } from './opponent-utils';

/**
 * Shapes the opponent-captain scope from the session: the opponent team name and roster,
 * and per votable date the opponent team's tally plus the opponent-votable/accepted flags.
 * Each date also carries its ISO range (for the four-part date cell) and only the
 * opponent side's own clash lines — undefined when never checked (no clash UI),
 * empty when checked clean. The organizer side's lines never reach the template.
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
    const ownClashes: Clash[] | undefined =
      pd.clashes === undefined ? undefined : team === 'home' ? pd.clashes.home : pd.clashes.away;
    return {
      id: pd.id,
      display: formatProposedDateDisplay(pd.dateTimeRange.start, locale),
      dateTimeRange: pd.dateTimeRange,
      ownClashes,
      opponentVotable: pd.opponentVotable,
      accepted: pd.accepted,
      yes: counts.yes,
      no: counts.no,
      ifNecessary: counts.ifNecessary,
    };
  });

  return {
    opponentTeamName,
    players: session.players.filter((p) => p.teamId === team),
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
 * Renders the opponent view as an HTMX partial: the swap target's own element
 * (`#opponent-view`) plus the out-of-band error container and status
 * announcement. The OOB elements live outside the view, so replacing it never
 * destroys their targets.
 */
export function renderOpponent(
  app: App,
  session: Postponement,
  extra: Partial<
    Pick<
      OpponentPageProps,
      'playerName' | 'playerError' | 'statusMessage' | 'checkNotice' | 'globalError'
    >
  > = {},
): string {
  const props: OpponentPageProps = {
    ...app.view,
    ...buildOpponentViewData(session, app.locale, currentSortParam(app)),
    ...extra,
    session,
    planningWindowEnded: planningWindowOf(session, app.clock().today()).ended,
    title: app.t('opponent_title'),
    opponentCaptainPassword: opponentPasswordFromRequest(app),
  };
  // A plain (non-HTMX) request still gets the full page; only the HTMX partial
  // is scoped to the view so the swap target matches the response root.
  if (!app.isPartial) {
    return app.render(<OpponentPage {...props} />);
  }
  return app.render(
    <>
      <ErrorContainer globalError={extra.globalError} isOob={true} />
      <SiteTitle headingTitle={opponentHeadingTitle(props)} isOob={true} />
      <OpponentHead {...props} isOob={true} />
      <OpponentWorkflowInstructions session={session} t={props.t} isOob={true} />
      <StatusAnnouncement message={extra.statusMessage} isOob={true} />
      <OpponentView {...props} />
    </>,
  );
}
