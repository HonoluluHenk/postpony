import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../../lib/__test-utils__/builders';
import { editApp, seedSession } from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { renderEditPartials } from './render-edit-partials';

describe('sort persistence', () => {
  const sortDates = [
    aProposedDate({
      id: 'pd-a',
      dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
      votable: true,
      venueNumber: 1,
    }),
    aProposedDate({
      id: 'pd-b',
      dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
      votable: true,
      venueNumber: 1,
    }),
  ];

  test('handleEditGet defaults to date grouping without a sort query', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({ params: { id: session.id } });
    await app.store.create(session);

    const html = await (await handleEditGet(app)).text();

    expect(html).toContain('value="date" checked');
    expect(html).toContain('Week 36');
  });

  test('handleEditGet renders availability grouping when ?sort=availability', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({ params: { id: session.id }, queries: { sort: 'availability' } });
    await app.store.create(session);

    const html = await (await handleEditGet(app)).text();

    expect(html).toContain('value="availability" checked');
    expect(html).toContain('<span>Not playable (2)</span>');
  });

  test('handleEditGet answers an HTMX sort request with the bare grid fragment', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({
      params: { id: session.id },
      queries: { sort: 'availability' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleEditGet(app)).text();

    expect(html).toContain(
      '<div id="edit-grid" class="edit-grid" data-focus-heading="#proposed-dates-management h2">',
    );
    expect(html).not.toContain('<main id="main-content"');
    expect(html).not.toContain('<!DOCTYPE html>');
  });

  test('renderEditPartials keeps the availability sort from the HX-Current-URL header', () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({
      headers: {
        'HX-Current-URL':
          'https://game-scheduler.localhost:3000/edit/test-session?sort=availability',
      },
    });

    const html = renderEditPartials(app, session);

    expect(html).toContain('value="availability" checked');
    expect(html).toContain('<span>Not playable (2)</span>');
  });

  test('renderEditPartials re-sends "How it works" as a partial with the new status default', () => {
    const app = editApp({ headers: { 'HX-Request': 'true' } });

    const voting = renderEditPartials(app, seedSession({ proposedDates: [aProposedDate()] }), {
      statusChanged: true,
    });
    const draft = renderEditPartials(app, seedSession(), { statusChanged: true });

    expect(voting).toMatch(
      /<hx-partial hx-target="#organizer-workflow"><details id="organizer-workflow"[^>]*(?<! open="")>/,
    );
    expect(draft).toMatch(
      /<hx-partial hx-target="#organizer-workflow"><details id="organizer-workflow"[^>]* open="">/,
    );
  });

  test('renderEditPartials leaves the page head alone when the status did not change', () => {
    const session = seedSession();
    const app = editApp({ headers: { 'HX-Request': 'true' } });

    const html = renderEditPartials(app, session);

    expect(html).not.toContain('id="edit-head"');
    expect(html).not.toContain('id="organizer-workflow"');
  });

  test('renderEditPartials defaults to date grouping without the header', () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp();

    const html = renderEditPartials(app, session);

    expect(html).toContain('value="date" checked');
    expect(html).toContain('Week 36');
  });

  test('renderEditPartials falls back to date grouping when the header URL is invalid', () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({ headers: { 'HX-Current-URL': 'not a url' } });

    const html = renderEditPartials(app, session);

    expect(html).toContain('value="date" checked');
  });

  test('renderEditPartials treats an unknown sort value as date', () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = editApp({
      headers: {
        'HX-Current-URL': 'https://game-scheduler.localhost:3000/edit/test-session?sort=bogus',
      },
    });

    const html = renderEditPartials(app, session);

    expect(html).toContain('value="date" checked');
  });

  test('handleEditGet renders the original match datetime when the session has one', async () => {
    const session = seedSession({
      proposedDates: sortDates,
      originalMatchDateTime: '2026-09-01T20:00',
    });
    const app = editApp({ params: { id: session.id } });
    await app.store.create(session);

    const html = await (await handleEditGet(app)).text();

    expect(html).toContain('Tu, Sep 1, 2026, 8:00 PM');
  });
});
