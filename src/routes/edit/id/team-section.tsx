import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Player, Team } from '../../../lib/models';
import type { TranslateFn } from '../../../locales';
import { withOrganizerPassword } from './edit-auth';

export interface TeamSectionProps {
  sessionId: string;
  organizerTeam: Team;
  homeTeam?: string;
  guestTeam?: string;
  players: Player[];
  t: TranslateFn;
  playerName?: string;
  teamId?: Team;
  error?: string;
  organizerPassword?: string;
  /** Confirmed: the rosters only, no add-player forms. */
  readOnly?: boolean;
}

const INPUT_IDS: Record<Team, string> = {home: 'playerName', away: 'playerNameAway'};

function TeamPlayers(props: TeamSectionProps & { team: Team }): JSX.Element | null {
  const {t, team} = props;
  const players = props.players.filter((player) => player.teamId === team);
  // Read-only, an empty roster would leave a heading over nothing.
  if (props.readOnly && players.length === 0) {
    return null;
  }
  // Named like "Votes by player": the club name, the role only as a fallback.
  const title = (team === 'home' ? props.homeTeam : props.guestTeam) ?? t(team === 'home' ? 'home_team' : 'away_team');
  // A failed submit without a team is reported on the home form.
  const invalid = (props.teamId ?? 'home') === team && !!props.error;
  const inputId = INPUT_IDS[team];
  const errorId = `${inputId}-error`;
  return (
    <>
      <h3>{title}</h3>
      <ul id={`${team}-player-list`} class="player-list" aria-label={title}>
        {players.map((player) => (
          <li key={player.id}>{player.name}</li>
        ))}
      </ul>
      {props.readOnly ? null : (
        <form hx-post={withOrganizerPassword(`/edit/${props.sessionId}/players`, props.organizerPassword)}
              hx-target="#edit-grid" class="add-player-form">
          <input type="hidden" name="teamId" value={team}/>
          <div class={`field label border${invalid ? ' invalid' : ''}`}>
            <input
              type="text"
              id={inputId}
              name="playerName"
              value={invalid ? props.playerName : undefined}
              required={!invalid}
              autocomplete="off"
              aria-invalid={invalid ? 'true' : undefined}
              aria-describedby={invalid ? errorId : undefined}
            />
            <label for={inputId}>{t('new_player_name')}</label>
            {invalid ? <span id={errorId} class="error" role="alert">{props.error}</span> : null}
          </div>
          <button type="submit" class="button border">{t('add_player')}</button>
        </form>
      )}
    </>
  );
}

/** Both teams' rosters, the own team first, each with its add-player form unless read-only; rendered inside the closed "Players" disclosure. */
export function TeamSection(props: TeamSectionProps): JSX.Element {
  const opponentTeam: Team = props.organizerTeam === 'home' ? 'away' : 'home';
  return (
    <div id="team-management">
      <TeamPlayers {...props} team={props.organizerTeam}/>
      <TeamPlayers {...props} team={opponentTeam}/>
    </div>
  );
}
