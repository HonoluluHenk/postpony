import { expect, test } from './fixtures';
import { EditPage, ScrapePage } from './pages';
import { filledButtonNames } from './semantic-asserts';
import { setViewport } from './viewports';
import { waitForIdle } from './wait-for-idle';

/** Per match row: does its Select share a line with the home team? */
async function selectOnTeamsLine(scrapePage: ScrapePage): Promise<boolean[]> {
  return scrapePage.matchRows.evaluateAll((rows) => rows.slice(1)
    .map((row) => {
      const home = (row as HTMLTableRowElement).cells.item(2)
        ?.getBoundingClientRect();
      const select = row.querySelector('button')
        ?.getBoundingClientRect();
      return home !== undefined && select !== undefined && select.top < home.bottom && select.bottom > home.top;
    }));
}

/**
 * Drives the full click-tt.ch scraping drilldown (leagues → groups → teams →
 * matches → create) end-to-end. The server is started with
 * `APP_CLICK_TT_FIXTURES_DIR` (see playwright.config.ts), so every scrape step is
 * served from the downloaded HTML fixtures in `src/lib/__fixtures__` instead of
 * the live site, keeping the test deterministic and offline.
 *
 * Because the fixtures are deterministic, the assertions check for the concrete
 * values they contain (league/group/team names and individual match rows)
 * rather than just generic shapes or counts.
 */
test.describe('Scraping Flow', () => {
  let scrapePage: ScrapePage;

  test.beforeEach(async ({page}) => {
    scrapePage = await new ScrapePage(page)
      .goto();
  });

  test('should list the concrete leagues from the start-page fixture', async ({page}) => {
    await expect(scrapePage.heading)
      .toBeVisible();

    // Concrete leagues from leagues.html.
    await expect(scrapePage.leagueLink('MTTV 2026/27'))
      .toBeVisible();
    await expect(scrapePage.leagueLink('Nationalliga 2026/27'))
      .toBeVisible();

    // The fixture lists exactly 12 leagues.
    await expect(scrapePage.listItems)
      .toHaveCount(12);

    await expect(page)
      .toBeAccessible();
  });

  test('should drill down through league, group, team and create a postponement', async ({page}) => {
    // 1. Leagues → pick a league
    await scrapePage.pickLeague('MTTV 2026/27');

    // 2. Groups → concrete groups from groups.html, then pick one
    await expect(scrapePage.groupsHeading)
      .toBeVisible();
    await expect(scrapePage.groupLink('HE 1. Liga'))
      .toBeVisible();
    await expect(scrapePage.groupLink('HE 2. Liga Gr. 1'))
      .toBeVisible();
    // The league-page fixture lists exactly 23 groups.
    await expect(scrapePage.listItems)
      .toHaveCount(23);
    await scrapePage.pickGroup('O40 1. Liga');

    // 3. Teams → concrete teams from group.html, then pick one
    await expect(scrapePage.teamsHeading)
      .toBeVisible();
    for (const team of
      [
        'Thun', 'Port', 'Burgdorf', 'Heimberg', 'Aarberg',
        'Solothurn', 'Bern', 'Ostermundigen',
      ])
    {
      await expect(scrapePage.teamLink(team))
        .toBeVisible();
    }
    // The group-page fixture lists exactly 8 teams.
    await expect(scrapePage.listItems)
      .toHaveCount(8);
    await scrapePage.pickTeam('Ostermundigen');

    // 4. Matches → concrete rows from team.html
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    // The action column has an accessible (visually-hidden) header.
    await expect(scrapePage.actionsColumnHeader)
      .toBeAttached();
    // header row + 14 match rows (7 first-half + 7 second-half).
    await expect(scrapePage.matchRows)
      .toHaveCount(15);

    // Concrete matches from the team-page fixture (matched by their date,
    // which uniquely identifies each leg of the schedule).
    const firstMatch = scrapePage.matchRow('29.08.2026');
    await expect(firstMatch)
      .toContainText('16:00');
    await expect(firstMatch)
      .toContainText('Thun');
    await expect(firstMatch)
      .toContainText('Ostermundigen');

    // Every match row offers exactly one Select button (the header row has
    // none): 14 match rows → 14 buttons. A reintroduced per-side button pair
    // would double this count and fail loudly.
    await expect(scrapePage.matchRows.getByRole('button'))
      .toHaveCount(14);
    await expect(scrapePage.matchRowButtons('29.08.2026'))
      .toHaveCount(1);
    await expect(scrapePage.selectButton('29.08.2026'))
      .toBeVisible();

    const returnMatch = scrapePage.matchRow('14.01.2027');
    await expect(returnMatch)
      .toContainText('Ostermundigen');
    await expect(returnMatch)
      .toContainText('Thun');

    // 5. Create a postponement from the first match via the single Select
    // button (Thun hosts Ostermundigen).
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('29.08.2026')
        .click(),
    ]);

    // 6. We land on the edit screen for the scraped match
    const editPage = new EditPage(page);
    await expect(editPage.heading)
      .toBeVisible();
    await expect(editPage.status)
      .toContainText('Draft');

    // 6b. The page heading shows the match and no longer offers scraping.
    await expect(editPage.heading)
      .toHaveText('Thun vs Ostermundigen');
    await expect(page.getByText('Sa August 29 4:00 PM 2026', {exact: true}))
      .toBeVisible();
    await expect(page.getByRole('link', {name: 'Find your match (click-tt.ch)'}))
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('should create with organizerTeam away when the organizer claims the guest side', async ({page}) => {
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Thun');

    // In Thun's return match (20.01.2027) Ostermundigen hosts Thun, so
    // selecting it maps to organizerTeam 'away'.
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('20.01.2027')
        .click(),
    ]);

    const editPage = new EditPage(page);
    await expect(editPage.heading)
      .toHaveText('Ostermundigen vs Thun');

    // The proposed-date field defaults to the original match's date/time,
    // rendered in the locale's input tokens (en-US default in e2e).
    await expect(editPage.proposedDateTimeInput)
      .toHaveValue('01/20/2027 07:45 pm');

    // Players (and the sharing links) appear once a Proposed Date exists.
    await editPage.addProposedDate('2027-01-28T20:00');
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);

    // Players scraped from both teams' rosters are prefilled: Thun uses
    // team-thun.html, Ostermundigen team.html, 3 players each.
    await editPage.openDisclosure(editPage.playersDisclosure);
    await expect(editPage.playerItems)
      .toHaveCount(6);
    for (const name of ['Linder, Christoph', 'Schmid, Oliver', 'Milcu, Sasha']) {
      await expect(editPage.playerItem(name))
        .toBeVisible();
    }
    for (const name of ['Nemeth, Philippe-Janos', 'Troxler, Roger', 'Wenger, Markus']) {
      await expect(editPage.playerItem(name))
        .toBeVisible();
    }

    // Claiming the guest side maps to organizerTeam 'away': the organizer's
    // roster (Thun) is stored as the away team, Ostermundigen as the home team.
    await expect(editPage.playerList('Thun'))
      .toContainText('Nemeth, Philippe-Janos');
    await expect(editPage.playerList('Ostermundigen'))
      .toContainText('Linder, Christoph');

    const ownTeamParticipantLink = page.getByRole('link', {
      name: 'My team invitation link (Thun)',
      exact: true,
    });
    const opponentCaptainLink = page.getByRole('link', {
      name: 'Opponent captain link (Ostermundigen)',
      exact: true,
    });
    await expect(ownTeamParticipantLink)
      .toHaveAttribute('href', /\/join\/[^/]+\/away\?token=.+/);
    await expect(opponentCaptainLink)
      .toHaveAttribute('href', /\/opponent\/[^?]+\?opponentCaptainPassword=.+/);
    await expect(page.getByRole('link', {name: /^(My team invitation link|Opponent captain link)/}))
      .toHaveCount(2);
    await expect(page.getByRole('link', {name: /^Opponent team invitation link/}))
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('should create with organizerTeam home when the organizer claims the home side', async ({page}) => {
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');

    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await expect(scrapePage.matchRowButtons('14.01.2027'))
      .toHaveCount(1);

    // In the return match (14.01.2027) Ostermundigen is the home team, so
    // selecting it maps to organizerTeam 'home'.
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('14.01.2027')
        .click(),
    ]);

    const editPage = new EditPage(page);
    await expect(editPage.heading)
      .toBeVisible();
    await expect(editPage.status)
      .toContainText('Draft');

    // Players (and the sharing links) appear once a Proposed Date exists.
    await editPage.addProposedDate('2027-01-19T20:00');
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);

    // Organizer roster (Ostermundigen) is stored as the home team, Thun as the
    // away team.
    await editPage.openDisclosure(editPage.playersDisclosure);
    await expect(editPage.playerItems)
      .toHaveCount(6);
    await expect(editPage.playerList('Ostermundigen'))
      .toContainText('Linder, Christoph');
    await expect(editPage.playerList('Thun'))
      .toContainText('Nemeth, Philippe-Janos');

    await expect(page)
      .toBeAccessible();
  });

  test('edit page shows the referenced Match read-only and no change action', async ({page}) => {
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');

    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await Promise.all([
      page.waitForURL(/\/edit\/.+/),
      scrapePage.selectButton('29.08.2026')
        .click(),
    ]);

    const editPage = new EditPage(page);
    await expect(editPage.heading)
      .toBeVisible();

    // The referenced Match (home vs guest, original date/time) is shown in the
    // page heading — Thun hosts Ostermundigen on 29.08.2026 16:00.
    await expect(editPage.heading)
      .toHaveText('Thun vs Ostermundigen');
    await expect(page.getByText('Sa August 29 4:00 PM 2026', {exact: true}))
      .toBeVisible();

    // No change-match affordance remains.
    await expect(editPage.changeMatchDetailsLink)
      .toHaveCount(0);
    await expect(page.getByRole('link', {name: 'Find the match on click-tt.ch instead'}))
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('phone: each match takes two lines, postponed ones are labelled, every match has its filled Select', async ({page}) => {
    await setViewport(page, 'phone');
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await waitForIdle(page);

    // click-tt's "v" (22.02., and "t/v" on 04.03.) reads as "Postponed"; a
    // lone "t" (home right exchanged, 15.03.) is no postponement.
    // click-tt's 00:00 means "time not set yet": named for screen readers
    // (desktop shows a dash, the phone nothing: see the baselines).
    await expect(scrapePage.matchRow('22.02.2027')
      .getByRole('cell', {name: 'time not set Postponed', exact: true}))
      .toBeVisible();
    await expect(scrapePage.matchRow('04.03.2027')
      .getByRole('cell', {name: 'time not set Postponed', exact: true}))
      .toBeVisible();
    await expect(scrapePage.matchRow('15.03.2027')
      .getByRole('cell', {name: 'time not set', exact: true}))
      .toHaveCount(1);
    await expect(scrapePage.matchRows.getByText('00:00'))
      .toHaveCount(0);
    await expect(scrapePage.matchRows.filter({hasText: 'Postponed'}))
      .toHaveCount(2);

    // Two lines: date and time, then home, guest and Select; no field labels.
    const row = scrapePage.matchRow('29.08.2026');
    const top = async (name: string): Promise<number> =>
      (await row.getByRole('cell', {name, exact: true})
        .boundingBox())?.y ?? Number.NaN;
    const dateLine = await top('Sa 29.08.2026');
    expect(await top('16:00'))
      .toBeCloseTo(dateLine, 0);
    const teamsLine = await top('Thun');
    expect(teamsLine)
      .toBeGreaterThan(dateLine);
    expect(await top('Ostermundigen'))
      .toBeCloseTo(teamsLine, 0);
    const select = await scrapePage.selectButton('29.08.2026')
      .boundingBox();
    const thun = await row.getByRole('cell', {name: 'Thun', exact: true})
      .boundingBox();
    expect(select && thun && select.y < thun.y + thun.height && select.y + select.height > thun.y)
      .toBe(true);
    // A long-past match warns that its 4-week window has ended; it stays
    // selectable, and its Select is described by the warning.
    // The short label "Too late" carries the long text as a tooltip, which
    // also describes the label and the row's Select for screen readers.
    const tooLate = row.getByRole('cell', {name: 'Too late', exact: true})
      .getByText('Too late');
    await expect(tooLate)
      .toHaveAccessibleDescription('4-week window ended');
    await expect(scrapePage.selectButton('29.08.2026'))
      .toHaveAccessibleDescription('4-week window ended');
    await expect(page.getByRole('tooltip', {name: '4-week window ended'})
      .first())
      .toBeHidden();
    await tooLate.focus();
    await expect(row.getByRole('tooltip', {name: '4-week window ended'}))
      .toBeVisible();
    // Focused, the tooltip joins the cell's name; leave focus off the page.
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur();
    });

    // Every fixture match keeps Select on the teams' line, and one without
    // that warning fits its two lines (a third one is ~110 px).
    expect(await selectOnTeamsLine(scrapePage))
      .not
      .toContain(false);
    for (const height of await scrapePage.matchRows.filter({hasNotText: 'Too late'}).evaluateAll(
      (rows) => rows.slice(1)
        .map((element) => element.getBoundingClientRect().height),
    )) {
      expect(height)
        .toBeLessThan(100);
    }

    // All matches are equal choices: each carries a filled Select (the
    // documented exception to "one filled button per view"), named after its
    // match so a screen reader's button list tells them apart.
    const filled = await filledButtonNames(page);
    expect(filled)
      .toHaveLength(14);
    expect(filled.every((name) => name.startsWith('Select')))
      .toBe(true);
    await expect(page.getByRole('button', {name: 'Select Thun – Ostermundigen, Sa 29.08.2026', exact: true}))
      .toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
      .toBe(true);
    await expect(page)
      .toBeAccessible();
    await expect(page)
      .toHaveScreenshot('scrape-matches-phone.png', {fullPage: true});
  });

  test('Escape hides the "Too late" tooltip and leaves focus on the label', async ({page}) => {
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await waitForIdle(page);
    const row = scrapePage.matchRow('29.08.2026');
    const tooLate = row.getByRole('cell', {name: 'Too late', exact: true})
      .getByText('Too late');
    const tooltip = row.getByRole('tooltip', {name: '4-week window ended'});

    await tooLate.focus();
    await expect(tooltip)
      .toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tooltip)
      .toBeHidden();
    await expect(tooLate)
      .toBeFocused();

    await scrapePage.selectButton('29.08.2026')
      .focus();
    await tooLate.focus();
    await expect(tooltip)
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
  });

  test('phone, German at 360 px: Select stays on the teams\' line', async ({page}) => {
    await setViewport(page, 'phoneSmall');
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    await page.goto(`${page.url()}&lang=de-CH`);
    await expect(page.getByRole('heading', {name: 'Wähle das zu verschiebende Spiel', level: 1}))
      .toBeVisible();
    await waitForIdle(page);

    await expect(scrapePage.matchRow('22.02.2027')
      .getByRole('cell', {name: 'Zeit noch offen Verschoben', exact: true}))
      .toBeVisible();
    await expect(scrapePage.matchRow('29.08.2026')
      .getByRole('cell', {name: 'Vorbei', exact: true})
      .getByText('Vorbei'))
      .toHaveAccessibleDescription('4-Wochen-Fenster abgelaufen');
    expect(await selectOnTeamsLine(scrapePage))
      .not
      .toContain(false);
    for (const height of await scrapePage.matchRows.filter({hasNotText: 'Vorbei'}).evaluateAll(
      (rows) => rows.slice(1)
        .map((element) => element.getBoundingClientRect().height),
    )) {
      expect(height)
        .toBeLessThan(100);
    }
  });

  test('desktop: the matches stay a table with a column per field', async ({page}) => {
    await setViewport(page, 'desktop');
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();

    for (const name of ['Date', 'Time', 'Home', 'Guest']) {
      await expect(page.getByRole('columnheader', {name, exact: true}))
        .toBeVisible();
    }
    await expect(scrapePage.matchRow('29.08.2026')
      .getByRole('cell', {name: 'Too late', exact: true}))
      .toBeVisible();
    await expect(page)
      .toBeAccessible();
    await waitForIdle(page);
    await expect(page)
      .toHaveScreenshot('scrape-matches-desktop.png', {fullPage: true});

    // The note column squeezes no cell onto a second line, in German either
    // (the Postponed chip stays beside its time).
    await page.goto(`${page.url()}&lang=de-CH`);
    await expect(page.getByRole('heading', {name: 'Wähle das zu verschiebende Spiel', level: 1}))
      .toBeVisible();
    await waitForIdle(page);
    for (const height of await scrapePage.matchRows.evaluateAll(
      (rows) => rows.slice(1)
        .map((element) => element.getBoundingClientRect().height),
    )) {
      expect(height)
        .toBeLessThan(55);
    }
  });

  test('should navigate back from groups to leagues', async ({page}) => {
    await scrapePage.pickLeague('MTTV 2026/27');
    await expect(scrapePage.groupsHeading)
      .toBeVisible();

    await scrapePage.clickBack();
    await expect(scrapePage.heading)
      .toBeVisible();

    await expect(page)
      .toBeAccessible();
  });

  test('a scrape submission carrying leftover change parameters behaves as a fresh mint', async ({page}) => {
    // Mint a Postponement first; its match is Ostermundigen vs Thun (the
    // createSession fixture drilldown picks the 14.01.2027 return match).
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    // Drive the wizard to the matches page and harvest the match-form fields.
    const scrapePage = await new ScrapePage(page)
      .goto();
    await scrapePage.pickLeague('MTTV 2026/27');
    await scrapePage.pickGroup('O40 1. Liga');
    await scrapePage.pickTeam('Ostermundigen');
    await expect(scrapePage.matchesHeading)
      .toBeVisible();
    const formValues = await page.locator('form[action="/create/scrape/match"]')
      .first()
      .evaluate((form): Record<string, string | string[]> => {
        const data: Record<string, string | string[]> = {};
        for (const el of form.querySelectorAll('input[type="hidden"]')) {
          const name = el.getAttribute('name') ?? '';
          const value = el.getAttribute('value') ?? '';
          if (name === 'playerName') {
            const existing = data[name];
            data[name] = Array.isArray(existing) ? [...existing, value] : [value];
          } else {
            data[name] = value;
          }
        }
        return data;
      });

    // Submit the same match with leftover change-mode parameters
    // (sessionId + organizerPassword). The wizard is mint-only: a brand-new
    // Postponement is created and the existing one is left untouched.
    const organizerPassword = new URL(session.editUrl).searchParams.get('organizerPassword') ?? '';
    const response = await page.request.post('/create/scrape/match', {
      form: {
        ...formValues,
        sessionId: session.id,
        organizerPassword,
      },
      // Do not follow the mint redirect: the Location header carries the fresh
      // session id we assert on.
      maxRedirects: 0,
      headers: {'Accept': 'text/html', 'Accept-Language': 'en-US'},
    });

    expect(response.status())
      .toBe(302);
    const location = response.headers()['location'] ?? '';
    const newId = new URL(location, page.url()).pathname.split('/')[2] ?? '';
    expect(newId.length)
      .toBeGreaterThan(0);
    expect(newId)
      .not
      .toBe(session.id);

    // The fresh mint is a live Draft on its own edit page. The harvested form
    // is the first match row (29.08.2026, Thun hosts Ostermundigen), so the
    // new Postponement shows that match.
    const freshResponse = await page.request.get(location, {
      headers: {'Accept-Language': 'en-US'},
    });
    expect(freshResponse.status())
      .toBe(200);
    const freshHtml = await freshResponse.text();
    expect(freshHtml)
      .toContain('Thun vs Ostermundigen');

    // The original Postponement is untouched: same match, still in its
    // pre-submission state (Voting, because createSession added a date), and
    // its proposed date is still in the list.
    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    await expect(editPage.heading)
      .toBeVisible();
    await expect(editPage.heading)
      .toContainText('Ostermundigen vs Thun');
    await expect(editPage.status)
      .toContainText('Voting');
    await expect(editPage.proposedDateRows)
      .toHaveCount(1);

    await expect(page)
      .toBeAccessible();
  });

  test('should not have any automatically detectable accessibility violations', async ({page}) => {
    await expect(page)
      .toBeAccessible();
  });
});
