import type { App } from '../../app';
import { HxResponseHeader } from '../../lib/hx-headers';
import { planningWindowOf } from '../../lib/league-rules';
import type { Player, Postponement } from '../../lib/models';
import { confirmedDate, PostponementRules } from '../../lib/postponement';
import { datePartsLine } from '../edit/id/proposed-dates-section';
import { ConfirmedInfoPage } from './confirmed-info';
import type { Team } from './join-utils';
import { VotePage, type VotePageDate, type VotePageProps, VoteSaveAnswer } from './vote';

export interface VoteViewOptions {
  session: Postponement;
  team: Team;
  token: string;
  player: Player;
  updated?: boolean;
}

export function renderConfirmedInfo(
  app: App,
  session: Postponement,
  context: {
    team: Team;
    token: string;
    playerId?: string;
  },
): Response {
  const { team, token } = context;
  // The export holds the confirmed date only, so it is offered only while that date is votable (the Organizer page's condition).
  const canExportCalendar = confirmedDate(session)?.votable === true;
  const html = app.render(
    <ConfirmedInfoPage
      {...app.view}
      session={session}
      sessionId={session.id}
      team={team}
      token={token}
      playerId={context.playerId}
      canExportCalendar={canExportCalendar}
    />,
  );

  return app.html(html);
}

export function renderVoteStep(app: App, options: VoteViewOptions): Response {
  const { session, team, token, player, updated = false } = options;
  const locale = app.locale;

  if (session.status === 'Confirmed') {
    // ponytail: an HTMX save that races the organizer's confirmation cannot swap
    // the info page into #vote-region, so tell htmx to reload the page instead.
    if (app.isPartial) {
      app.setHeader(HxResponseHeader.Refresh, 'true');
    }
    return renderConfirmedInfo(app, session, { team, token, playerId: player.id });
  }

  const rules = new PostponementRules();
  const visibleDates = rules.pollDates(session, team);

  const proposedDates: VotePageDate[] = visibleDates.map((pd) => {
    const current = session.votes.find(
      (vt) => vt.proposedDateId === pd.id && vt.participantId === player.id,
    );
    const counts = rules.tallyFor(session, pd, team);
    return {
      id: pd.id,
      // The Organizer page's date-row format, so the rows read like the head.
      display: datePartsLine(pd.dateTimeRange.start, locale),
      dateTimeRange: { start: pd.dateTimeRange.start },
      currentVote: current?.type ?? '',
      yes: counts.yes,
      ifNecessary: counts.ifNecessary,
      no: counts.no,
      venueNumber: pd.venueNumber,
      venueOccupancy: pd.venueOccupancy,
    };
  });

  if (app.isPartial && proposedDates.length === 0) {
    // The last date was hidden meanwhile: the head's Status, outside #vote-region, changes too.
    app.setHeader(HxResponseHeader.Refresh, 'true');
  }

  const pageProps: VotePageProps = {
    ...app.view,
    session,
    sessionId: session.id,
    team,
    token,
    playerId: player.id,
    playerName: player.name,
    planningWindowEnded: planningWindowOf(session, app.clock().today()).ended,
    proposedDates,
    venues: session.venues,
    updated,
  };

  // ponytail: a vote save is an HTMX swap of #vote-region, so a partial request gets just
  // that fragment and the status message; a full navigation (calendar link, reload) gets
  // the whole page with the same region inside.
  return app.html(
    app.isPartial
      ? app.render(<VoteSaveAnswer {...pageProps} />)
      : app.render(<VotePage {...pageProps} />),
  );
}
