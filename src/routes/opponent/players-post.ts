import * as v from 'valibot';
import type { App } from '../../app';
import { mapValidationToErrors } from '../../lib/map-validation-to-errors';
import { isPlayerNameTaken, opponentTeam, requireChangesOpen } from '../../lib/postponement';
import { captainPassword } from '../captain/open-as-captain';
import { opponentCaptain } from './opponent-utils';
import { renderOpponent } from './render-opponent';
import { runOpponentCommand } from './run-opponent-command';

export const handleOpponentPlayersPost = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const values = await app.body({ all: true });
  const playerId = typeof values['playerId'] === 'string' ? values['playerId'].trim() : '';
  const removing = playerId !== '';

  return runOpponentCommand(app, {
    apply: (rules, session) => {
      if (removing) {
        // Defense-in-depth: only a player on the opponent team may be removed.
        const target = session.players.find((p) => p.id === playerId);
        if (target?.teamId !== opponentTeam(session)) {
          return session;
        }
        return rules.removePlayer(session, playerId);
      }

      // Before validation: Confirmed renders no roster form to show a field error in.
      requireChangesOpen(session);
      const playerSchema = v.object({
        playerName: v.pipe(
          v.string(),
          v.trim(),
          v.minLength(1, app.t('player_name_required')),
          v.check(
            (name) => !isPlayerNameTaken(session, opponentTeam(session), name),
            app.t('player_name_taken'),
          ),
        ),
      });
      const validation = v.safeParse(playerSchema, values);
      if (!validation.success) {
        const errors = mapValidationToErrors(validation);
        if (app.isPartial) {
          return app.html(
            renderOpponent(app, session, {
              playerName: typeof values['playerName'] === 'string' ? values['playerName'] : '',
              playerError: errors.fields['playerName'],
              globalError: errors.global,
            }),
            { status: 400 },
          );
        }
        return app.redirect(
          `/opponent/${id}?opponentCaptainPassword=${captainPassword(app, opponentCaptain)}`,
        );
      }

      return rules.addPlayer(session, validation.output.playerName, opponentTeam(session)).session;
    },
    message: removing ? app.t('player_removed') : app.t('player_added'),
  });
};
