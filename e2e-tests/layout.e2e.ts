import type { Page } from '@playwright/test';
import { boxOf } from './box-of';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage, ScrapePage, StartPage } from './pages';
import { waitForIdle } from './wait-for-idle';

// Why these widths: 320 px is the smallest supported one (WCAG 2.2 AA, reflow), so it
// overflows first; 640 px is the tablet layout at its tightest; from 1280 px on the
// column no longer grows. English only at 320 px: it is not always shorter than German.
const CHECKS = [
  { locale: 'de-CH', widths: [320, 640, 1280] },
  { locale: 'en-US', widths: [320] },
] as const;

const DATES = ['2027-01-23T18:00', '2027-01-30T12:00', '2027-02-08T20:00'] as const;
const LONG_TEAM_NAME = 'Spielgemeinschaft Münchenbuchsee-Zollikofen 2';

/**
 * Checks the page at `url` in every language and width: one load per language, then
 * only a resize. Every disclosure is open, so its content is checked too; `prepare`
 * opens what a load closes.
 */
async function expectLayoutFits(
  page: Page,
  url = page.url(),
  prepare?: () => Promise<void>,
): Promise<void> {
  for (const { locale, widths } of CHECKS) {
    const localized = new URL(url, page.url());
    localized.searchParams.set('lang', locale);
    await page.goto(localized.href);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await prepare?.();
    await page.locator('details').evaluateAll((all) => {
      all.forEach((details) => {
        details.setAttribute('open', '');
      });
    });
    await waitForIdle(page);
    for (const width of widths) {
      await test.step(`${locale}, ${String(width)} px`, async () => {
        await page.setViewportSize({ width, height: 800 });
        // Soft: one run names the problems of every width.
        await expect.soft(page).toFitTheLayout();
      });
    }
  }
}

/** Accepts the first date as the Opponent Captain and confirms it as the Organizer. */
async function confirmFirstDate(
  page: Page,
  opponentCaptainHref: string,
  editUrl: string,
): Promise<void> {
  await (await new OpponentPage(page).goto(opponentCaptainHref)).toggleAccepted(0);
  const editPage = await new EditPage(page).goto(editUrl);
  await editPage.confirmDate(0);
  await expect(editPage.reopenButton()).toBeVisible();
}

test.describe('Nothing is cut off, from the smallest phone to the desktop', () => {
  test('start page', async ({ page }) => {
    await new StartPage(page).goto();
    await expectLayoutFits(page);
  });

  test('wizard: league, group, team and match', async ({ page }) => {
    test.slow(); // four pages
    const wizard = await new ScrapePage(page).goto();
    await expect(wizard.heading).toBeVisible();
    const urls = [page.url()];
    await wizard.pickLeague('MTTV 2026/27');
    await expect(wizard.groupsHeading).toBeVisible();
    urls.push(page.url());
    await wizard.pickGroup('O40 1. Liga');
    await expect(wizard.teamsHeading).toBeVisible();
    urls.push(page.url());
    await wizard.pickTeam('Ostermundigen');
    await expect(wizard.matchesHeading).toBeVisible();
    urls.push(page.url());
    for (const url of urls) {
      await expectLayoutFits(page, url);
    }
  });

  test('Organizer: Draft', async ({ page }) => {
    await EditPage.createSession(page);
    await expectLayoutFits(page);
  });

  test('Organizer: Voting, also with "Add dates" open', async ({ page }) => {
    const { editPage } = await EditPage.createSession(page, DATES);
    await expectLayoutFits(page);
    await expectLayoutFits(page, page.url(), async () => editPage.openAddDates());
  });

  test('Organizer: Confirmed', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    await confirmFirstDate(page, session.opponentCaptainHref, session.editUrl);
    await expectLayoutFits(page);
  });

  test('Opponent Captain: Voting', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    await expectLayoutFits(page, session.opponentCaptainHref);
  });

  test('Opponent Captain: Confirmed', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    await confirmFirstDate(page, session.opponentCaptainHref, session.editUrl);
    await expectLayoutFits(page, session.opponentCaptainHref);
  });

  test('Opponent Captain and Organizer: a long team name', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES, { guestTeam: LONG_TEAM_NAME });
    await expectLayoutFits(page, session.opponentCaptainHref);
    await expect(page.getByRole('heading', { name: LONG_TEAM_NAME, level: 1 })).toBeVisible();
    await expectLayoutFits(page, session.editUrl);
  });

  test('join: name entry and vote', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    await expectLayoutFits(page, session.homeHref);
    const joinPage = new JoinPage(page);
    await joinPage.join('Alice');
    await expectLayoutFits(page);
    await expect(joinPage.voteHeading).toBeVisible();
  });

  test('join: Confirmed', async ({ page }) => {
    const { session } = await EditPage.createSession(page, DATES);
    await confirmFirstDate(page, session.opponentCaptainHref, session.editUrl);
    await expectLayoutFits(page, session.homeHref);
  });
});

test('every chip popup of both captain pages is fully on the smallest screen, in German', async ({
  page,
}) => {
  const { session } = await EditPage.createSession(page, DATES);
  await page.setViewportSize({ width: 320, height: 800 });
  for (const href of [session.editUrl, session.opponentCaptainHref]) {
    const url = new URL(href, page.url());
    url.searchParams.set('lang', 'de-CH');
    await page.goto(url.href);
    await waitForIdle(page);
    const chips = page.locator('main button[popovertarget]:visible');
    await expect(chips).not.toHaveCount(0);
    for (const chip of await chips.all()) {
      await chip.click();
      const popup = page.locator('.chip-details:popover-open');
      await expect(popup).toHaveCount(1);
      await expect(popup).toBeInViewport({ ratio: 1 });
      await page.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
    }
  }
});

/**
 * How many pixels of two equally large PNG pictures (base64) visibly differ; the browser
 * decodes them. Visibly: a colour channel by more than 8 of 255. The white of a date's card
 * differs from the page by 10, the blended edge of the bar's round corners by up to 6.
 */
async function differingPixels(page: Page, first: string, second: string): Promise<number> {
  return page.evaluate(
    async (pictures) => {
      const [a, b] = await Promise.all(
        pictures.map(async (picture) => {
          const image = new Image();
          image.src = `data:image/png;base64,${picture}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
          if (context === null) {
            throw new Error('no canvas to compare the pictures on');
          }
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      const pixels = new Set<number>();
      a?.forEach((value, index) => {
        if (Math.abs(value - (b?.[index] ?? 0)) > 8) {
          pixels.add(Math.floor(index / 4));
        }
      });
      return pixels.size;
    },
    [first, second],
  );
}

/** --radius-card. */
const CORNER = 12;
/**
 * The blended edge of the round corners lets up to 19 single pixels through, which nobody
 * sees. The smallest part of a date that showed, a strip 1 px wide, was 36.
 */
const SEAM_PIXELS = 24;

/** Scrolls a whole date under the pinned bar and names each step at which part of it shows. */
async function datesThatShowThroughTheBar(
  page: Page,
  joinPage: JoinPage,
): Promise<readonly string[]> {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  const card = await boxOf(joinPage.voteGroup(0));
  const bar = await boxOf(joinPage.setAllControls);
  const start = card.y - bar.height - 16;
  await page.evaluate((y) => {
    window.scrollTo(0, y);
  }, start);
  const pinned = await boxOf(joinPage.setAllControls);
  expect(pinned.y, 'the bar is pinned').toBeLessThan(bar.y);
  // From the top of the screen to the bar's lower corners: beside those a date may show.
  const clip = {
    x: pinned.x,
    y: 0,
    width: pinned.width,
    height: Math.floor(pinned.y + pinned.height - CORNER),
  };

  // A picture, not elementFromPoint: the label stands half above the painted bar, where
  // the bar takes the click although the date behind it is visible.
  async function pictureOfTheBar(datesAre: 'visible' | 'hidden'): Promise<string> {
    await page.evaluate((visibility) => {
      document.getElementById('vote-form')?.style.setProperty('visibility', visibility);
    }, datesAre);
    return (await page.screenshot({ clip })).toString('base64');
  }
  // Then the date's lower edge is at the top of the screen.
  const end = card.height + bar.height + 16;
  const showsDate: string[] = [];
  for (let offset = 0; offset < end; offset += 12) {
    await page.evaluate((y) => {
      window.scrollTo(0, y);
    }, start + offset);
    const pixels = await differingPixels(
      page,
      await pictureOfTheBar('visible'),
      await pictureOfTheBar('hidden'),
    );
    if (pixels > SEAM_PIXELS) {
      showsDate.push(`scrolled by ${String(offset)} px: ${String(pixels)} pixels of a date`);
    }
  }
  expect(
    await page.evaluate(() => window.scrollY),
    'the page scrolled far enough to pass the whole date',
  ).toBeGreaterThanOrEqual(start + end - 13);
  return showsDate;
}

test.describe('The pinned "Set all" bar', () => {
  /** Without a clash, so all of them are on the vote page and it is long enough to scroll. */
  const FREE_DATES = ['2027-01-14T20:00', '2027-01-21T18:30', '2027-01-23T18:00'] as const;

  async function openVotePage(page: Page, width: number): Promise<JoinPage> {
    const { session } = await EditPage.createSession(page, FREE_DATES);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await page.setViewportSize({ width, height: 320 });
    await waitForIdle(page);
    return joinPage;
  }

  for (const width of [320, 390, 1280]) {
    test(`${String(width)} px: no part of a date shows on it, behind its label or above it`, async ({
      page,
    }) => {
      const joinPage = await openVotePage(page, width);

      expect(await datesThatShowThroughTheBar(page, joinPage)).toEqual([]);
    });
  }

  test('no part of a date shows around the alert of a failed "Set all"', async ({ page }) => {
    const joinPage = await openVotePage(page, 320);
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    await joinPage.setAllControls.getByRole('button', { name: 'Set all: No', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    expect(await datesThatShowThroughTheBar(page, joinPage)).toEqual([]);
  });

  test('scrolls away with the page with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const joinPage = await openVotePage(page, 390);

    await joinPage.voteGroup(2).scrollIntoViewIfNeeded();
    await expect(joinPage.voteGroup(2)).toBeInViewport();

    await expect(joinPage.setAllControls).not.toBeInViewport();
  });
});
