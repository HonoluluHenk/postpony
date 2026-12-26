import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { editApp, expectConfirmedChangeRejected, seedSession } from './__test-utils__/edit-app';
import { handleProposedDateVisibilityPost } from './proposed-date-visibility-post';

describe('handleProposedDateVisibilityPost', () => {
  test('flips the votable flag on for a closed date', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', votable: 'true' },
    });
    await app.store.create(session);

    await handleProposedDateVisibilityPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.votable).toBe(true);
  });

  test('flips the votable flag off for an open date', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', votable: 'false' },
    });
    await app.store.create(session);

    await handleProposedDateVisibilityPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.votable).toBe(false);
  });

  test('renders the partial with the updated switch state when partial', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', votable: 'true' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateVisibilityPost(app)).text();

    expect(html).toContain('<div id="proposed-dates-management"');
    expect(html).toContain('proposed-date-visibility?proposedDateId=pd-1&amp;votable=false');
    expect(html).toContain('proposed-date-confirm?proposedDateId=pd-1');
    expectAnnounced(html, 'Date shown');
  });

  test.each([
    ['hiding the last visible date adds the step', false, true, 'false', true],
    ['showing the first date drops the step', false, false, 'true', false],
  ])('%s "Show a date." in the head', async (_case, other, votable, query, stepShown) => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable }),
        aProposedDate({ id: 'pd-2', votable: other }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', votable: query },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateVisibilityPost(app)).text();

    expect(html).toContain(
      '<hx-partial hx-target="#edit-head"><header id="edit-head" class="edit-head">',
    );
    expect(html.includes('<li>Show a date.</li>')).toBe(stepShown);
    // A collapsed "How it works" stays as it is.
    expect(html).not.toContain('id="organizer-workflow"');
  });

  test('hiding one of several visible dates leaves the head alone', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', votable: 'false' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateVisibilityPost(app)).text();

    expect(html).not.toContain('id="edit-head"');
  });

  test('updating visibility with a missing proposedDateId is a no-op', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { votable: 'false' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateVisibilityPost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.votable).toBe(true);
    expectAnnounced(html, 'Date hidden');
  });

  test.each([
    ['hiding', 'confirmed-date', 'false'],
    ['showing', 'other-date', 'true'],
  ])('rejects %s a date while Confirmed', async (_action, proposedDateId, votable) => {
    await expectConfirmedChangeRejected(handleProposedDateVisibilityPost, {
      queries: { proposedDateId, votable },
    });
  });
});
