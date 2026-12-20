import type { App } from '../../app';
import { requireOpponentCaptain } from './opponent-utils';
import { renderOpponent } from './render-opponent';

export const handleOpponentGet = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const { session } = stored;
  await requireOpponentCaptain(app, session);

  return app.html(renderOpponent(app, session));
};
