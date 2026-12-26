import { type Mocked, vi } from 'vitest';
import type { ClickTT } from '../click-tt-scraper';

/** A click-tt whose eight calls are `vi.fn()`: a spec answers and asserts on them. */
export type FakeClickTT = Mocked<ClickTT>;

/** The answer of a call the spec gave none: it rejects, so a handler gets no silent default. */
function unanswered(call: keyof ClickTT): () => Promise<never> {
  return () =>
    Promise.reject(
      new Error(`Unexpected click-tt call ${call}: the spec gave the fake no answer for it`),
    );
}

/**
 * The click-tt of the mock `App` (ADR-0036). Every call rejects until the spec answers it:
 * `clickTT.fetchMatches.mockResolvedValue([...])`, then `createApp({ clickTT })`.
 */
export function fakeClickTT(): FakeClickTT {
  return {
    fetchLeagues: vi.fn<ClickTT['fetchLeagues']>(unanswered('fetchLeagues')),
    fetchGroups: vi.fn<ClickTT['fetchGroups']>(unanswered('fetchGroups')),
    fetchTeams: vi.fn<ClickTT['fetchTeams']>(unanswered('fetchTeams')),
    fetchMatches: vi.fn<ClickTT['fetchMatches']>(unanswered('fetchMatches')),
    fetchPlayers: vi.fn<ClickTT['fetchPlayers']>(unanswered('fetchPlayers')),
    fetchClubId: vi.fn<ClickTT['fetchClubId']>(unanswered('fetchClubId')),
    fetchVenues: vi.fn<ClickTT['fetchVenues']>(unanswered('fetchVenues')),
    fetchClubMeetings: vi.fn<ClickTT['fetchClubMeetings']>(unanswered('fetchClubMeetings')),
  };
}
