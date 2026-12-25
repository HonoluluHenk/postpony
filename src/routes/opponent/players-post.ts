import * as v from 'valibot';
import type { App } from '../../app';
import { mapValidationToErrors } from '../../lib/map-validation-to-errors';
import { isPlayerNameTaken, opponentTeam, requireChangesOpen } from '../../lib/postponement';
import { runCaptainCommand } from '../captain/run-captain-command';
import { opponentCaptain } from './render-opponent';

export const handleOpponentPlayersPost = async (app: App): Promise<Response> => {
  const values = await app.body({ all: true });
  const playerId = typeof values['playerId'] === 'string' ? values['playerId'].trim() : '';

  return runCaptainCommand(app, opponentCaptain, (rules, session) => {
    const team = opponentTeam(session);
    if (playerId !== '') {
      // Defense-in-depth: only a player on the opponent team may be removed.
      const onTeam = session.players.some((p) => p.id === playerId && p.teamId === team);
      return {
        kind: 'changed',
        session: onTeam ? rules.removePlayer(session, playerId) : session,
        message: app.t('player_removed'),
      };
    }

    // Before validation: Confirmed renders no roster form to show a field error in.
    requireChangesOpen(session);
    const playerSchema = v.object({
      playerName: v.pipe(
        v.string(),
        v.trim(),
        v.minLength(1, app.t('player_name_required')),
        v.check((name) => !isPlayerNameTaken(session, team, name), app.t('player_name_taken')),
      ),
    });
    const validation = v.safeParse(playerSchema, values);
    if (!validation.success) {
      const errors = mapValidationToErrors(validation);
      return {
        kind: 'refused',
        extras: {
          playerName: typeof values['playerName'] === 'string' ? values['playerName'] : '',
          playerError: errors.fields['playerName'],
          globalError: errors.global,
        },
      };
    }

    return {
      kind: 'changed',
      session: rules.addPlayer(session, validation.output.playerName, team).session,
      message: app.t('player_added'),
    };
  });
};
