import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Player, Team } from '../../../lib/models';
import { opponentTeam, teamName } from '../../../lib/postponement';
import type { TranslateFn } from '../../../locales';
import { AddPlayerForm } from '../../partials/add-player-form';
import { withOrganizerPassword } from './edit-auth';

export interface TeamSectionProps {
  sessionId: string;
  organizerTeam: Team;
  homeTeam: string;
  guestTeam: string;
  players: Player[];
  t: TranslateFn;
  playerName?: string | undefined;
  teamId?: Team | undefined;
  error?: string | undefined;
  organizerPassword?: string | undefined;
}

const INPUT_IDS: Record<Team, string> = { home: 'playerName', away: 'playerNameAway' };

function TeamPlayers(
  props: TeamSectionProps & {
    team: Team;
  },
): JSX.Element {
  const { t, team } = props;
  // Named like "Votes by player": the club name, the role only as a fallback.
  const title = teamName(props, team, t);
  const headingId = `${team}-players-heading`;
  // A failed submit without a team is reported on the home form.
  const invalid = (props.teamId ?? 'home') === team && !!props.error;
  return (
    <>
      <h3 id={headingId}>{title}</h3>
      <ul id={`${team}-player-list`} class="player-list" aria-label={title}>
        {props.players
          .filter((player) => player.teamId === team)
          .map((player) => (
            <li key={player.id}>{player.name}</li>
          ))}
      </ul>
      <AddPlayerForm
        action={withOrganizerPassword(`/edit/${props.sessionId}/players`, props.organizerPassword)}
        target="#edit-grid"
        inputId={INPUT_IDS[team]}
        teamId={team}
        labelledBy={headingId}
        value={props.playerName}
        error={invalid ? props.error : undefined}
        t={t}
      />
    </>
  );
}

/** Both teams' rosters, the own team first, each with its add-player form; rendered inside the closed "Players" disclosure. */
export function TeamSection(props: TeamSectionProps): JSX.Element {
  return (
    <div id="team-management">
      <TeamPlayers {...props} team={props.organizerTeam} />
      <TeamPlayers {...props} team={opponentTeam(props)} />
    </div>
  );
}
