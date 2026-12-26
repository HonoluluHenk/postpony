import { describe, expect, test, vi } from 'vitest';
import { aProposedDate } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { editApp, ORGANIZER_PASSWORD, seedSession } from './__test-utils__/edit-app';
import { handleConfirmDatePost } from './confirm-date-post';

describe('handleConfirmDatePost', () => {
  test('confirms a votable date and locks the session', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
    });
    const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
    await app.store.create(session);

    await handleConfirmDatePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Confirmed');
    expect(stored?.confirmedProposedDateId).toBe('pd-1');
  });

  test('is a no-op for a date that is not votable', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
    });
    const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
    await app.store.create(session);

    await handleConfirmDatePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Voting');
    expect(stored?.confirmedProposedDateId).toBeUndefined();
  });

  test('is idempotent: confirming the same date again keeps the locked state', async () => {
    const session = seedSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-1',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
    });
    const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
    await app.store.create(session);

    await handleConfirmDatePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Confirmed');
    expect(stored?.confirmedProposedDateId).toBe('pd-1');
  });

  test('confirming a clashing date renders the inline warning and moves to Confirmed', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          votable: true,
          accepted: true,
          clashes: { home: [{ opponent: 'Thun', start: '2025-09-01T18:00' }], away: [] },
        }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Confirmed');
    expect(stored?.confirmedProposedDateId).toBe('pd-1');
    expect(html).toContain('A scheduled match clashes with this date.');
    // The clash warning is the single polite status announcement; the plain
    // confirmation is not also announced.
    expectAnnounced(html, 'A scheduled match clashes with this date.');
  });

  test('confirming a clash-free date renders no warning', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          votable: true,
          accepted: true,
          clashes: { home: [], away: [] },
        }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    expect(html).not.toContain('A scheduled match clashes with this date.');
    expectAnnounced(html, 'Date confirmed');
  });

  test('judges the warning from the date found via confirmedProposedDateId, not the query', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({
          id: 'pd-clashing',
          votable: true,
          accepted: true,
          clashes: { home: [{ opponent: 'Thun', start: '2025-09-01T18:00' }], away: [] },
        }),
        aProposedDate({
          id: 'pd-clean',
          votable: true,
          accepted: true,
          clashes: { home: [], away: [] },
        }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-clean' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.confirmedProposedDateId).toBe('pd-clean');
    expect(html).not.toContain('A scheduled match clashes with this date.');
  });

  test('renders the partial with the reopen control and no confirm control when partial', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    expect(html).toContain(
      `hx-post="/edit/${session.id}/reopen?organizerPassword=${ORGANIZER_PASSWORD}"`,
    );
    expect(html).not.toContain('proposed-date-confirm');
    expect(html).toContain('<span>Status: Confirmed</span>');
    expect(html).toContain(
      '<li>Export the date to your calendar.</li><li>To change the date, reopen the postponement.</li>',
    );
    expect(html.match(/id="status-chip"/g)).toHaveLength(1);
    // The confirmed date leads as the h1; with no other date there is no date list.
    expect(html).not.toContain('<article class="date-row');
    // The confirmed outcome is announced via the shared status element.
    expectAnnounced(html, 'Date confirmed');
  });

  test('re-renders the page head as a partial because the status changed', async () => {
    const session = seedSession({
      status: 'Voting',
      homeTeam: 'Home Team',
      guestTeam: 'Guest Team',
      originalMatchDateTime: '2026-09-02T16:00',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    expect(html).toMatch(
      /<hx-partial hx-target="#edit-head"><header id="edit-head" class="edit-head">\s*<h1>Mo September 1 8:00 PM 2025<\/h1>\s*<p class="edit-head-matchup">Home Team vs Guest Team<\/p>\s*<div class="edit-head-meta">\s*<span>Originally We September 2 4:00 PM 2026<\/span>\s*<button type="button" id="status-chip" class="chip" [^>]*><span>Status: Confirmed<\/span>/,
    );
    expect(html).not.toContain('class="bookmark-line"');
  });

  test('confirming with a missing proposedDateId is a no-op (no save, voting stays unlocked)', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleConfirmDatePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Voting');
    expect(stored?.confirmedProposedDateId).toBeUndefined();
    expect(saveSpy).not.toHaveBeenCalled();
    expectAnnounced(
      html,
      'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.',
    );
  });

  test('is a no-op for a date that is not accepted and announces the feedback', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleConfirmDatePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Voting');
    expect(stored?.confirmedProposedDateId).toBeUndefined();
    expect(saveSpy).not.toHaveBeenCalled();
    expectAnnounced(
      html,
      'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.',
    );
    expect(html).not.toContain('Date confirmed');
  });

  test('is a no-op for a date the opponent made non-votable and announces the feedback', async () => {
    const session = seedSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable: true, accepted: true, opponentVotable: false }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const html = await (await handleConfirmDatePost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.status).toBe('Voting');
    expect(stored?.confirmedProposedDateId).toBeUndefined();
    expectAnnounced(
      html,
      'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.',
    );
  });

  test('does not replace a confirmed date when a direct request targets another eligible date', async () => {
    const session = seedSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-1',
      proposedDates: [
        aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
        aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true, accepted: true }),
      ],
    });
    const app = editApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-2' },
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await handleConfirmDatePost(app);
    const html = await response.text();

    const stored = (await app.store.get(session.id))?.session;
    expect(response.status).toBe(200);
    expect(stored?.status).toBe('Confirmed');
    expect(stored?.confirmedProposedDateId).toBe('pd-1');
    expect(saveSpy).not.toHaveBeenCalled();
    expectAnnounced(
      html,
      'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.',
    );
    expect(html).not.toContain('Date confirmed');
  });
});
