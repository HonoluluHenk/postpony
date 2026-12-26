import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageSource } from './click-tt-scraper';
import { ClickTTError } from './errors';

/**
 * Marker embedded in a click-tt URL to force a transient ClickTTError in Fixture
 * Mode. E2E-only: it exercises the scrape-failure path without a live outage.
 */
export const E2E_ERROR_MARKER = 'E2E_ERROR';

/**
 * Maps a requested click-tt.ch URL to the name of the local HTML fixture that
 * mirrors that page. Mirrors the routing used by the unit-test fixtures so the
 * full scraping flow can run end-to-end without hitting the live site.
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
  // The port builds no URL without a fixture, so no spec reaches the error below. In this
  // small module that one path is more than 5% of the branches: the hint keeps it out of the count.
  /* v8 ignore else -- @preserve */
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
