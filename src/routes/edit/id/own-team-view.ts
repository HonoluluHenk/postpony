import type { AppLocale } from '../../../locales';
import type { Player, Postponement, Team } from '../../../lib/models';
import { PostponementRules, type OwnTeamDateResults } from '../../../lib/postponement';
import { formatProposedDateDisplay } from '../../../lib/temporal-utils';

/** One team's per-player votes on one Proposed Date, with its localized display and ISO start. */
export type TeamDateResults = OwnTeamDateResults & { display: string; start: string };

export interface OwnTeamView {
  organizerPlayers: Player[];
  ownTeamResults: TeamDateResults[];
  opponentPlayers: Player[];
  opponentResults: TeamDateResults[];
}

/**
 * Shapes both teams' per-player votes for the edit view: each team's roster players in
 * roster order (the vote table's columns) and, per proposed date, the per-player votes
 * plus the "N/M voted" count and non-voter list, each date carrying a localized display
 * string and its ISO start. The organizer team drives the row dots; both teams fill
 * "Votes by player".
 */
export function buildOwnTeamView(session: Postponement, locale: AppLocale): OwnTeamView {
  const rules = new PostponementRules();
  const startByDateId = new Map(session.proposedDates.map((pd) => [pd.id, pd.dateTimeRange.start]));
  const teamResults = (team: Team): TeamDateResults[] => rules.ownTeamResults(session, team).map((result) => {
    // ponytail: dateIds come from the same proposedDates array the map is built
    // from, so the lookup is guaranteed; a cast keeps a dead branch out.
    const start = startByDateId.get(result.dateId) as string;
    return {...result, start, display: formatProposedDateDisplay(start, locale)};
  });
  const opponentTeam: Team = session.organizerTeam === 'home' ? 'away' : 'home';
  return {
    organizerPlayers: session.players.filter((p) => p.teamId === session.organizerTeam),
    ownTeamResults: teamResults(session.organizerTeam),
    opponentPlayers: session.players.filter((p) => p.teamId === opponentTeam),
    opponentResults: teamResults(opponentTeam),
  };
}
