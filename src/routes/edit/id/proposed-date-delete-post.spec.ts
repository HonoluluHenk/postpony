import { describe, expect, test, vi } from 'vitest';
import { aPlayer, aProposedDate, aVote } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { editApp, expectConfirmedChangeRejected, seedSession } from './__test-utils__/edit-app';
import { handleProposedDateDeletePost } from './proposed-date-delete-post';

describe('handleProposedDateDeletePost', () => {
  test('removes the date and its votes', async () => {
    const session = seedSession({
      status: 'Voting',
      players: [aPlayer({ id: 'player-1' })],
      proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
      votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
    });
    const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
    await app.store.create(session);

    await handleProposedDateDeletePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates.map((pd) => pd.id)).toEqual(['pd-2']);
    expect(stored?.votes).toHaveLength(0);
  });

  test('renders the partial with the remaining date-management controls when partial', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable: true }),
        aProposedDate({ id: 'pd-2', votable: false }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateDeletePost(app)).text();

    expect(html).toContain('<div id="proposed-dates-management"');
    expect(html).not.toContain('proposedDateId=pd-1');
    expect(html).toContain('proposedDateId=pd-2');
    // The deleted outcome is announced via the shared status element.
    expectAnnounced(html, 'Proposed date deleted');
  });

  test('deleting the last date returns to the Draft view and re-sends the page head', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleProposedDateDeletePost(app)).text();

    expect((await app.store.get(session.id))?.session.status).toBe('Draft');
    expect(html).toContain('<span>Status: Draft</span>');
    expect(html).toContain(
      '<hx-partial hx-target="#edit-head"><header id="edit-head" class="edit-head">',
    );
    expect(html).toContain('<h2>Generate proposed dates</h2>');
    expect(html).not.toContain('Sharing links');
  });

  test('deleting with a missing proposedDateId is a no-op', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleProposedDateDeletePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates).toHaveLength(1);
    expect(saveSpy).not.toHaveBeenCalled();
    expectAnnounced(html, 'Proposed date deleted');
  });

  test.each(['confirmed-date', 'other-date'])(
    'rejects deleting %s while Confirmed',
    async (proposedDateId) => {
      await expectConfirmedChangeRejected(handleProposedDateDeletePost, {
        queries: { proposedDateId },
      });
    },
  );
});
