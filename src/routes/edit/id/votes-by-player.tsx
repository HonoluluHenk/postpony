import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Player, Team, Vote } from '../../../lib/models';
import type { AppLocale, TranslateFn } from '../../../locales';
import type { OwnTeamView, TeamDateResults } from './own-team-view';
import { dateParts, dotClass, voteText } from './proposed-dates-section';

export interface VotesByPlayerProps extends OwnTeamView {
  organizerTeam: Team;
  homeTeam?: string;
  guestTeam?: string;
  locale: AppLocale;
  t: TranslateFn;
}

function TeamVotesTable(props: {
  id: string;
  name: string;
  players: readonly Player[];
  results: readonly TeamDateResults[];
  locale: AppLocale;
  t: TranslateFn;
}): JSX.Element | null {
  if (props.players.length === 0) {
    return null;
  }
  const {t} = props;
  // "Joined" is inferred from having voted on any date (see PostponementRules.teamCompletion).
  const joined = (playerId: string): boolean =>
    props.results.some((result) => result.votes.some((cell) => cell.playerId === playerId && cell.vote));
  return (
    <>
      <h3 id={props.id}>{props.name}</h3>
      {/* ponytail: player columns are narrow (vertical names), so ~10 fit at 390 px;
          a larger roster scrolls inside this focusable region, never the page. */}
      <div class="votes-table-scroll" role="region" aria-labelledby={props.id} tabindex={0}>
        <table aria-labelledby={props.id}>
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">{t('proposed_date_time_label')}</span></th>
              {props.players.map((player) => (
                <th scope="col" key={player.id}>
                  <span class="votes-player">
                    {player.name}
                    {joined(player.id) ? null : <> <span class="votes-not-joined">({t('not_joined')})</span></>}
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
                      <span>{parts.day} {parts.date}</span>
                      <span>{parts.time}</span>
                    </span>
                  </th>
                  {result.votes.map((cell) => (
                    <td key={cell.playerId}>
                      <span class={`vote-dot ${dotClass(cell.vote)}`} aria-hidden="true"/>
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
  if (props.ownTeamResults.length === 0) {
    return null;
  }
  const {t} = props;
  const names: Record<Team, string> = {
    home: props.homeTeam ?? t('home_team'),
    away: props.guestTeam ?? t('away_team'),
  };
  const opponentTeam: Team = props.organizerTeam === 'home' ? 'away' : 'home';
  const legend: (Vote['type'] | null)[] = ['Yes', 'IfNecessary', 'No', null];
  return (
    <details id="votes-by-player" class="edit-section">
      <summary><h2>{t('votes_by_player')}</h2></summary>
      {/* Colour key for sighted users; each cell names its vote for screen readers. */}
      <p class="votes-legend" aria-hidden="true">
        {legend.map((vote) => (
          <span key={String(vote)}><span class={`vote-dot ${dotClass(vote)}`}/>{voteText(vote, t)}</span>
        ))}
      </p>
      <TeamVotesTable id="votes-by-player-own" name={names[props.organizerTeam]} players={props.organizerPlayers}
                      results={props.ownTeamResults} locale={props.locale} t={t}/>
      <TeamVotesTable id="votes-by-player-opponent" name={names[opponentTeam]} players={props.opponentPlayers}
                      results={props.opponentResults} locale={props.locale} t={t}/>
    </details>
  );
}
