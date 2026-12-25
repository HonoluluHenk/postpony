import type { App } from '../../app';
import { openAsCaptain } from '../captain/open-as-captain';
import { opponentCaptain } from './opponent-utils';
import { renderOpponent } from './render-opponent';

export const handleOpponentGet = async (app: App): Promise<Response> => {
  const { session } = await openAsCaptain(app, opponentCaptain);

  return app.html(renderOpponent(app, session));
};
