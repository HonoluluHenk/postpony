import * as v from 'valibot';
import type { App } from '../../../app';
import { mapValidationToErrors } from '../../../lib/map-validation-to-errors';
import type { Team } from '../../../lib/models';
import { isPlayerNameTaken, requireChangesOpen } from '../../../lib/postponement';
import { runCaptainCommand } from '../../captain/run-captain-command';
import { organizerCaptain } from './render-edit-partials';

export const handleEditPlayersPost = async (app: App): Promise<Response> => {
  const values = await app.body({ all: true });

  return runCaptainCommand(app, organizerCaptain, (rules, session) => {
    // Before validation: Confirmed renders no roster form to show a field error in.
    requireChangesOpen(session);
    const playerSchema = v.pipe(
      v.object({
        playerName: v.pipe(v.string(), v.trim(), v.minLength(1, app.t('player_name_required'))),
        teamId: v.optional(v.picklist(['home', 'away']), 'home'),
      }),
      v.forward(
        v.check(
          ({ playerName, teamId }) => !isPlayerNameTaken(session, teamId, playerName),
          app.t('player_name_taken'),
        ),
        ['playerName'],
      ),
    );
    const validation = v.safeParse(playerSchema, values);
    if (!validation.success) {
      const errors = mapValidationToErrors(validation);
      const teamId: Team = values['teamId'] === 'away' ? 'away' : 'home';
      return {
        kind: 'refused',
        extras: {
          playerName: typeof values['playerName'] === 'string' ? values['playerName'] : '',
          teamId,
          playerError: errors.fields['playerName'],
          globalError: errors.global,
          playersOpen: true,
        },
      };
    }

    const { playerName, teamId } = validation.output;
    return {
      kind: 'changed',
      session: rules.addPlayer(session, playerName, teamId).session,
      message: app.t('player_added'),
      extras: { playersOpen: true },
    };
  });
};
