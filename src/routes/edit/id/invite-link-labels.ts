import type { Postponement } from '../../../lib/models';
import type { TranslateFn } from '../../../locales';
import { opponentTeam, storedTeamName } from '../../../lib/postponement';

export interface InviteLinkLabels {
  own: string;
  opponentCaptain: string;
}

/**
 * Labels the two invitation links the organizer's edit page renders: the link for
 * `organizerTeam` reads "my team", the opponent side's captain link reads "opponent
 * captain". A side without a stored team name gets the plain label without parentheses.
 */
export function inviteLinkLabels(session: Postponement, t: TranslateFn): InviteLinkLabels {
  function ownLabel(): string {
    const name = storedTeamName(session, session.organizerTeam);
    return name === undefined
      ? t('invite_link_own_label')
      : t('invite_link_own_label_named', { teamName: name });
  }

  function captainLabel(): string {
    const name = storedTeamName(session, opponentTeam(session));
    return name === undefined
      ? t('invite_link_opponent_captain_label')
      : t('invite_link_opponent_captain_label_named', { teamName: name });
  }

  return { own: ownLabel(), opponentCaptain: captainLabel() };
}
