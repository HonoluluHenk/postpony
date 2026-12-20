import type { Postponement, Team } from '../../../lib/models';
import {
  opponentTeam,
  type OwnTeamDateResults,
  PostponementRules,
} from '../../../lib/postponement';
import { formatProposedDateDisplay } from '../../../lib/temporal-utils';
import type { AppLocale } from '../../../locales';

/** One team's per-player votes on one Proposed Date, with its localized display and ISO start. */
export type TeamDateResults = OwnTeamDateResults & {
  display: string;
};

export interface TeamVotesView {
  ownTeamResults: TeamDateResults[];
  opponentResults: TeamDateResults[];
}

/**
 * Shapes both teams' per-player votes for the edit view: per proposed date, the per-player votes
 * in roster order (the vote table's columns)
 * plus the "N/M voted" count and non-voter list, each date carrying a localized display
 * string and its ISO start. The organizer team drives the row dots; both teams fill
 * "Votes by player".
 */
export function buildTeamVotesView(session: Postponement, locale: AppLocale): TeamVotesView {
  const rules = new PostponementRules();
  const teamResults = (team: Team): TeamDateResults[] =>
    rules
      .ownTeamResults(session, team)
      .map((result) => ({ ...result, display: formatProposedDateDisplay(result.start, locale) }));
  return {
    ownTeamResults: teamResults(session.organizerTeam),
    opponentResults: teamResults(opponentTeam(session)),
  };
}
