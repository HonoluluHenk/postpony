import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate, aVote } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { editApp, ORGANIZER_PASSWORD, seedSession } from './__test-utils__/edit-app';
import { handleReopenPost } from './reopen-post';

describe('handleReopenPost', () => {
  test('reopens a confirmed session: Voting, count + 1, history, votes, and flags kept', async () => {
    const session = seedSession({
      status: 'Confirmed',
      reopenCount: 0,
      confirmedProposedDateId: 'pd-1',
      players: [aPlayer({ id: 'player-1' })],
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable: true }),
        aProposedDate({ id: 'pd-2', votable: false }),
      ],
      votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
    });
    const app = editApp({ params: { id: session.id } });
    await app.store.create(session);

    await handleReopenPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Voting');
    expect(stored?.reopenCount).toBe(1);
    expect(stored?.confirmedProposedDateId).toBe('pd-1');
    expect(stored?.proposedDates).toEqual(session.proposedDates);
    expect(stored?.votes).toEqual(session.votes);
  });

  test('renders the partial with the date-management controls and reopen count when partial', async () => {
    const session = seedSession({
      status: 'Confirmed',
      reopenCount: 0,
      confirmedProposedDateId: 'pd-1',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);

    const html = await (await handleReopenPost(app)).text();

    expect(html).toContain(
      `hx-post="/edit/${session.id}/proposed-date-confirm?proposedDateId=pd-1&amp;organizerPassword=${ORGANIZER_PASSWORD}"`,
    );
    expect(html).toContain('Times reopened: 1');
    expect(html).toContain('<span>Status: Voting</span>');
    expect(html).toContain('<li>Confirm an accepted date.</li>');
    expect(html.match(/id="status-chip"/g)).toHaveLength(1);
    expectAnnounced(html, 'Postponement reopened');
    expect(html).not.toContain(`hx-post="/edit/${session.id}/reopen"`);
  });
});
