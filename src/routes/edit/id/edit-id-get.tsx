import type { App } from '../../../app';
import { EditPage, type EditPageProps } from './edit';
import { organizerPasswordFromRequest, requireOrganizerCaptain } from './edit-auth';
import {
  addFormDefaults,
  buildEditPartialsData,
  renderEditGridPartial,
} from './render-edit-partials';
import { currentSortParam } from '../../partials/sort-control';

export const handleEditGet = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const stored = await app.store.get(id);
  if (!stored) {
    app.notFound(app.t('session_not_found'));
  }
  const { session } = stored;
  await requireOrganizerCaptain(app, session);

  const organizerPassword = organizerPasswordFromRequest(app);
  const locale = app.locale;

  const sort = currentSortParam(app);
  const today = app.clock().today();

  const props: EditPageProps = {
    ...app.view,
    title: app.t('edit_postponement_title', { name: session.name }),
    session,
    organizerPassword,
    currentUrl: app.currentUrl(),
    ...addFormDefaults(session, locale, today),
    ...buildEditPartialsData(session, locale, today, sort),
  };

  // The sort radio GETs this route with `#edit-grid` as the swap target, so an
  // HTMX request gets the grid fragment; a plain request gets the full page.
  const html = app.isPartial
    ? renderEditGridPartial(app, props)
    : app.render(<EditPage {...props} />);

  return app.html(html);
};
