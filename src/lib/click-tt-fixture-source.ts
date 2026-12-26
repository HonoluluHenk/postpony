import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageSource } from './click-tt-scraper';
import { ClickTTError } from './errors';

/**
 * Marker embedded in a click-tt URL to force a transient ClickTTError in Fixture
 * Mode. E2E-only: it exercises the scrape-failure path without a live outage.
 * The same string is a literal in `e2e-tests/error-handling.e2e.ts` and in the
 * bundle check of `scripts/worker-local.sh`: a rename must change all three.
 */
export const E2E_ERROR_MARKER = 'E2E_ERROR';

/**
 * Maps a requested click-tt.ch URL to the name of the local HTML fixture that
 * mirrors that page, so the full scraping flow can run end-to-end without
 * hitting the live site.
 */
function fixtureNameForUrl(url: string): string {
  if (url.includes('teamPortrait')) {
    const teamtable = new URL(url).searchParams.get('teamtable');
    if (teamtable === '1732195') {
      return 'team-thun.html';
    }
    return 'team.html';
  }
  if (url.includes('groupPage')) {
    return 'group.html';
  }
  if (url.includes('leaguePage')) {
    return 'groups.html';
  }
  if (url.includes('clubInfoDisplay')) {
    return 'club-venues.html';
  }
  if (url.includes('clubMeetings')) {
    return 'club-meetings.html';
  }
  if (url.includes('index.htm')) {
    return 'leagues.html';
  }
  throw new Error(`No fixture for URL: ${url}`);
}

/**
 * The page source of Fixture Mode (ADR-0036): the downloaded click-tt.ch pages in
 * `fixturesDir`, without a request. Node-only, for development and e2e: only
 * `src/index.ts` wires it, and the Worker never imports this module (lint and
 * `npm run worker:smoke` check it).
 */
export function fixturePageSource(fixturesDir: string): PageSource {
  return async function readPage(url) {
    if (url.includes(E2E_ERROR_MARKER)) {
      // ponytail: E2E-only failure seam — lets e2e force a ClickTTError on any
      // scrape step without touching the network or the fixture files.
      throw new ClickTTError(`click-tt.ch returned 503 (e2e error marker) on url ${url}`);
    }
    return readFile(join(fixturesDir, fixtureNameForUrl(url)), 'utf-8');
  };
}
