import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Team, Vote } from '../../../lib/models';
import { opponentTeam, teamName } from '../../../lib/postponement';
import type { AppLocale, TranslateFn } from '../../../locales';
import { dateParts, dotClass, voteText } from './proposed-dates-section';
import type { TeamDateResults, TeamVotesView } from './team-votes-view';

export interface VotesByPlayerProps extends TeamVotesView {
  organizerTeam: Team;
  homeTeam: string;
  guestTeam: string;
  locale: AppLocale;
  t: TranslateFn;
}

/** The team's players in roster order, read off the first date's cells (every date lists them all). */
function rosterOf(results: readonly TeamDateResults[]): TeamDateResults['votes'] {
  return results[0]?.votes ?? [];
}

function TeamVotesTable(props: {
  id: string;
  name: string;
  results: readonly TeamDateResults[];
  locale: AppLocale;
  t: TranslateFn;
}): JSX.Element | null {
  const players = rosterOf(props.results);
  if (players.length === 0) {
    return null;
  }
  const { t } = props;
  return (
    <>
      <h3 id={props.id}>{props.name}</h3>
      {/* ponytail: player columns are narrow (vertical names), so ~10 fit at 390 px;
       a larger roster scrolls inside this focusable region, never the page. */}
      <div class="votes-table-scroll" role="region" aria-labelledby={props.id} tabindex={0}>
        <table aria-labelledby={props.id}>
          <thead>
            <tr>
              <th scope="col">
                <span class="visually-hidden">{t('proposed_date_time_label')}</span>
              </th>
              {players.map((player) => (
                <th scope="col" key={player.playerId}>
                  <span class="votes-player">
                    {player.playerName}
                    {player.joined ? null : (
                      <>
                        {' '}
                        <span class="votes-not-joined">({t('not_joined')})</span>
                      </>
                    )}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.results.map((result) => {
              const parts = dateParts(result.start, props.locale);
              return (
                <tr key={result.dateId}>
                  <th scope="row">
                    <span class="visually-hidden">{result.display}</span>
                    <span class="votes-date" aria-hidden="true">
                      <span>
                        {parts.day} {parts.date}
                      </span>
                      <span>{parts.time}</span>
                    </span>
                  </th>
                  {result.votes.map((cell) => (
                    <td key={cell.playerId}>
                      <span class={`vote-dot ${dotClass(cell.vote)}`} aria-hidden="true" />
                      <span class="visually-hidden">{voteText(cell.vote, t)}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * "Votes by player": one closed disclosure below the Proposed Dates with a
 * date-by-player table per team, the organizer's own team first. The only
 * place the Opponent's votes appear by name.
 */
export function VotesByPlayer(props: VotesByPlayerProps): JSX.Element | null {
  // Without dates, or with no player on either team, there is nothing to tabulate (a legend alone is no section).
  if (rosterOf(props.ownTeamResults).length === 0 && rosterOf(props.opponentResults).length === 0) {
    return null;
  }
  const { t } = props;
  const legend: (Vote['type'] | null)[] = ['Yes', 'IfNecessary', 'No', null];
  return (
    <details id="votes-by-player" class="edit-section">
      <summary>
        <h2>{t('votes_by_player')}</h2>
      </summary>
      {/* Colour key for sighted users; each cell names its vote for screen readers. */}
      <p class="votes-legend" aria-hidden="true">
        {legend.map((vote) => (
          <span key={String(vote)}>
            <span class={`vote-dot ${dotClass(vote)}`} />
            {voteText(vote, t)}
          </span>
        ))}
      </p>
      <TeamVotesTable
        id="votes-by-player-own"
        name={teamName(props, props.organizerTeam, t)}
        results={props.ownTeamResults}
        locale={props.locale}
        t={t}
      />
      <TeamVotesTable
        id="votes-by-player-opponent"
        name={teamName(props, opponentTeam(props), t)}
        results={props.opponentResults}
        locale={props.locale}
        t={t}
      />
    </details>
  );
}
