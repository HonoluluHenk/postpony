import type { App } from '../../../app';
import { captainPassword, openAsCaptain } from '../../captain/open-as-captain';
import { currentSortParam } from '../../partials/sort-control';
import { EditPage, type EditPageProps } from './edit';
import { organizerCaptain } from './edit-auth';
import {
  addFormDefaults,
  buildEditPartialsData,
  renderEditGridPartial,
} from './render-edit-partials';

export const handleEditGet = async (app: App): Promise<Response> => {
  const { session } = await openAsCaptain(app, organizerCaptain);

  const organizerPassword = captainPassword(app, organizerCaptain);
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
