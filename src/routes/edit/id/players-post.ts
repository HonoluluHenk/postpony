import * as v from 'valibot';
import type { App } from '../../../app';
import { mapValidationToErrors } from '../../../lib/map-validation-to-errors';
import type { Team } from '../../../lib/models';
import { organizerPasswordFromRequest } from './edit-auth';
import { renderEditPartials } from './render-edit-partials';
import { requireChangesOpen, runEditCommand } from './run-edit-command';

const PlayerSchema = v.object({
  playerName: v.pipe(v.string(), v.trim(), v.minLength(1, 'Player name is required')),
  teamId: v.optional(v.picklist(['home', 'away']), 'home'),
});

export const handleEditPlayersPost = (app: App): Promise<Response> => {
  const id = app.requireParam('id');

  return runEditCommand(app, {
    apply: async (rules, session) => {
      requireChangesOpen(app, session);
      const values = await app.body({all: true});
      const validation = v.safeParse(PlayerSchema, values);

      if (!validation.success) {
        const errors = mapValidationToErrors(validation);

        if (app.isPartial) {
          return app.html(renderEditPartials(app, session, {
            playerName: (values['playerName'] as string | undefined) ?? '',
            teamId: (values['teamId'] as Team | undefined) ?? 'home',
            playerError: errors.fields['playerName'],
            globalError: errors.global,
            playersOpen: true,
          }), {status: 400});
        }

        return app.redirect(`/edit/${id}?organizerPassword=${organizerPasswordFromRequest(app)}`);
      }

      const {playerName, teamId} = validation.output;
      return rules.addPlayer(session, playerName, teamId).session;
    },
    message: app.t('player_added'),
    extras: {playersOpen: true},
    redirectTo: `/edit/${id}`,
  });
};
