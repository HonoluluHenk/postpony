import * as v from 'valibot';
import type { App } from '../../../app';
import { mapValidationToErrors } from '../../../lib/map-validation-to-errors';
import { isPlayerNameTaken, requireChangesOpen } from '../../../lib/postponement';
import { captainPassword } from '../../captain/open-as-captain';
import { organizerCaptain } from './edit-auth';
import { renderEditPartials } from './render-edit-partials';
import { runEditCommand } from './run-edit-command';

export const handleEditPlayersPost = (app: App): Promise<Response> => {
  const id = app.requireParam('id');

  return runEditCommand(app, {
    apply: async (rules, session) => {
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
      const values = await app.body({ all: true });
      const validation = v.safeParse(playerSchema, values);

      if (!validation.success) {
        const errors = mapValidationToErrors(validation);

        if (app.isPartial) {
          return app.html(
            renderEditPartials(app, session, {
              playerName: typeof values['playerName'] === 'string' ? values['playerName'] : '',
              teamId: values['teamId'] === 'away' ? 'away' : 'home',
              playerError: errors.fields['playerName'],
              globalError: errors.global,
              playersOpen: true,
            }),
            { status: 400 },
          );
        }

        return app.redirect(
          `/edit/${id}?organizerPassword=${captainPassword(app, organizerCaptain)}`,
        );
      }

      const { playerName, teamId } = validation.output;
      return rules.addPlayer(session, playerName, teamId).session;
    },
    message: app.t('player_added'),
    extras: { playersOpen: true },
    redirectTo: `/edit/${id}`,
  });
};
