import type { Locator, Page } from '@playwright/test';
import { boxOf } from './box-of';
import { enlargeText } from './enlarge-text';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage, ScrapePage, StartPage } from './pages';
import { setViewport, type ViewportName, viewports } from './viewports';
import { waitForIdle } from './wait-for-idle';

// English on the smallest phone too: it is not always shorter than German.
const CHECKS = [
  { locale: 'de-CH', sizes: ['phoneSmall', 'tablet', 'desktop'] },
  { locale: 'en-US', sizes: ['phoneSmall'] },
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
  for (const { locale, sizes } of CHECKS) {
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
    for (const size of sizes) {
      await test.step(`${locale}, ${size}`, async () => {
        await setViewport(page, size);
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
    // The availability bands have tooltips of their own.
    await expectLayoutFits(page, page.url(), async () => {
      await page.getByText(/^(Verfügbarkeit|Availability)$/).click();
      await expect(page.getByRole('tooltip', { includeHidden: true })).not.toHaveCount(1);
    });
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
  await setViewport(page, 'phoneSmall');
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

/** The open or closed tooltips that forced colours, which drop the background, leave without an edge. */
async function tooltipsWithoutEdge(tooltips: Locator): Promise<readonly string[]> {
  return tooltips.evaluateAll((all) =>
    all
      .filter((tooltip) => {
        const { borderStyle, borderWidth, borderColor } = getComputedStyle(tooltip);
        return (
          borderStyle !== 'solid' || borderWidth !== '1px' || borderColor === 'rgba(0, 0, 0, 0)'
        );
      })
      .map((tooltip) => tooltip.textContent),
  );
}

test('every kind of tooltip has an edge in forced colours', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const { session, editPage } = await EditPage.createSession(page, DATES);
  const tooltips = page.getByRole('tooltip', { includeHidden: true });

  await editPage.sortBy('Availability');
  await expect(tooltips.filter({ hasText: 'Not enough available players' })).toHaveCount(1);
  await expect(tooltips.filter({ hasText: "Re-check both teams' schedules" })).toHaveCount(1);
  expect(await tooltipsWithoutEdge(tooltips)).toEqual([]);

  const joinPage = await new JoinPage(page).goto(session.homeHref);
  await joinPage.join('Alice');
  await expect(tooltips.filter({ hasText: 'Yes, I have time' })).not.toHaveCount(0);
  expect(await tooltipsWithoutEdge(tooltips)).toEqual([]);
});

test('the tooltip of an availability band is on the smallest screen with enlarged text', async ({
  page,
}) => {
  const { editPage } = await EditPage.createSession(page, DATES);
  await editPage.sortBy('Availability');
  await setViewport(page, 'phoneSmall');
  await enlargeText(page);
  const tooltip = page.getByRole('tooltip', { name: 'Not enough available players' });

  await page.getByText(/^Not playable/).hover();

  await expect(tooltip).toBeVisible();
  const { x, width } = await boxOf(tooltip);
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(viewports.phoneSmall.width);
});

test('"Remove" ends where the opponent roster ends', async ({ page }) => {
  const { session } = await EditPage.createSession(page, DATES);
  const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
  await opponentPage.addPlayer('Alexandra');
  const row = await boxOf(opponentPage.playerItem('Alexandra'));

  const button = await boxOf(page.getByRole('button', { name: /^Remove.*Alexandra/ }));

  expect(button.x + button.width).toBeCloseTo(row.x + row.width, 0);
});

/** The words of the elements' text that a line break splits; a hyphen may end a line. */
async function splitWords(texts: Locator): Promise<readonly string[]> {
  return texts.evaluateAll((elements) =>
    elements.flatMap((element) => {
      const node = element.firstChild;
      return Array.from((node?.textContent ?? '').matchAll(/[^\s-]+-?/g))
        .filter(({ 0: word, index }) => {
          const range = document.createRange();
          range.setStart(node ?? element, index);
          range.setEnd(node ?? element, index + word.length);
          return new Set(Array.from(range.getClientRects(), ({ top }) => top)).size > 1;
        })
        .map(([word]) => word);
    }),
  );
}

test('the names of the opponent roster wrap between words, on the smallest screen too', async ({
  page,
}) => {
  const { session } = await EditPage.createSession(page, DATES);
  const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
  await opponentPage.addPlayer('Alexandra Hohenstein-Wittgenstein');
  await expect(opponentPage.playerItem('Alexandra')).toBeVisible();
  await setViewport(page, 'phoneSmall');

  for (const { locale } of CHECKS) {
    const url = new URL(session.opponentCaptainHref, page.url());
    url.searchParams.set('lang', locale);
    await page.goto(url.href);
    await waitForIdle(page);
    const names = page.locator('#opponent-roster li .max');
    await expect(names.filter({ hasText: 'Alexandra' })).toBeVisible();
    expect(await splitWords(names), locale).toEqual([]);
  }
});

test('a roster name of one very long word breaks instead of running out of its row', async ({
  page,
}) => {
  const { session } = await EditPage.createSession(page, DATES);
  const opponentPage = await new OpponentPage(page).goto(session.opponentCaptainHref);
  const name = 'Wolfeschlegelsteinhausenbergerdorff'.repeat(2);
  await opponentPage.addPlayer(name);
  await expect(opponentPage.playerItem(name)).toBeVisible();
  await setViewport(page, 'phoneSmall');

  await expect(page).toFitTheLayout();
});

/** The room between a button's border and its text, above and below. */
async function roomAroundText(button: Locator): Promise<{ above: number; below: number }> {
  return button.evaluate((element) => {
    const text = Array.from(element.childNodes).find((node) => node.nodeType === Node.TEXT_NODE);
    const range = document.createRange();
    range.selectNodeContents(text ?? element);
    const { top, bottom } = range.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return {
      above: top - box.top - element.clientTop,
      below: box.bottom - element.clientTop - bottom,
    };
  });
}

test('vote page, German: a button grows with a text that wraps, and only then', async ({
  page,
}) => {
  const { session } = await EditPage.createSession(page, DATES);
  const joinPage = await new JoinPage(page).goto(session.homeHref);
  await joinPage.join('Alice');
  await joinPage.switchLanguage('de-CH');
  await waitForIdle(page);
  const buttons = ['Nicht du? Als jemand anderes abstimmen', 'Als Kalender exportieren (.ics)'].map(
    (name) => page.getByRole('link', { name }),
  );
  const MIN_ROOM = 6;

  await setViewport(page, 'desktop');
  for (const button of buttons) {
    expect((await boxOf(button)).height, 'height with one line').toBe(40);
  }

  await setViewport(page, 'phoneSmall');
  for (const size of ['normal', 'enlarged'] as const) {
    if (size === 'enlarged') {
      await enlargeText(page);
    }
    for (const button of buttons) {
      const { above, below } = await roomAroundText(button);
      expect.soft(above, `${size} text, above`).toBeGreaterThanOrEqual(MIN_ROOM);
      expect.soft(below, `${size} text, below`).toBeGreaterThanOrEqual(MIN_ROOM);
    }
  }
});

test('every open picker is fully between the edges of the smallest screen', async ({ page }) => {
  await EditPage.createSession(page);
  await setViewport(page, 'phoneSmall');
  const buttons = page.getByRole('button', { name: /^Open (calendar|time picker)/ });
  // The generator's From and To, its seven weekdays, and the single date.
  await expect(buttons).toHaveCount(10);
  for (const button of await buttons.all()) {
    await button.click();
    const picker = page.locator('.air-datepicker.-active-');
    await expect(picker).toHaveCount(1);
    // It slides in: wait for its place.
    await expect
      .poll(async () => {
        const { x, width } = await boxOf(picker);
        return x >= 0 && x + width <= viewports.phoneSmall.width;
      })
      .toBe(true);
    await page.reload();
  }
});

test('the focus ring of a control that Tab scrolls into view is whole', async ({ page }) => {
  const { editPage } = await EditPage.createSession(page, DATES);
  await setViewport(page, 'phoneSmall', { height: 400 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  const ring = 6;
  const cut: string[] = [];
  await editPage.heading.click();
  for (let step = 0; step < 25; step += 1) {
    await page.keyboard.press('Tab');
    const result = await page.evaluate((reach) => {
      const { activeElement } = document;
      if (activeElement === null || activeElement === document.body) {
        return undefined;
      }
      const { top, bottom } = activeElement.getBoundingClientRect();
      return top - reach < 0 || bottom + reach > window.innerHeight
        ? `${activeElement.outerHTML.slice(0, 80)}: ${String(top)} to ${String(bottom)}`
        : undefined;
    }, ring);
    if (result !== undefined) {
      cut.push(result);
    }
  }
  expect(cut).toEqual([]);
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

  async function openVotePage(page: Page, size: ViewportName): Promise<JoinPage> {
    const { session } = await EditPage.createSession(page, FREE_DATES);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');
    await setViewport(page, size, { height: 320 });
    await waitForIdle(page);
    return joinPage;
  }

  for (const size of ['phoneSmall', 'phone', 'desktop'] as const) {
    test(`${size}: no part of a date shows on it, behind its label or above it`, async ({
      page,
    }) => {
      const joinPage = await openVotePage(page, size);

      expect(await datesThatShowThroughTheBar(page, joinPage)).toEqual([]);
    });
  }

  test('no part of a date shows around the alert of a failed "Set all"', async ({ page }) => {
    const joinPage = await openVotePage(page, 'phoneSmall');
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    await joinPage.setAllControls.getByRole('button', { name: 'Set all: No', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    expect(await datesThatShowThroughTheBar(page, joinPage)).toEqual([]);
  });

  /** At every scroll step, Shift+Tab from the second date to the first: where is its option? */
  async function optionsHiddenByTheBar(page: Page, joinPage: JoinPage): Promise<readonly string[]> {
    const last = joinPage.voteGroup(1).getByRole('radio').first();
    const hidden: string[] = [];
    // From "below the bar" to "scrolled past": in between, the bar lies over the first date.
    const { y: card } = await boxOf(joinPage.voteGroup(0));
    const start = card + (await page.evaluate(() => window.scrollY)) - 240;
    for (let y = start; y <= start + 400; y += 20) {
      await last.evaluate((radio, top) => {
        radio.focus({ preventScroll: true });
        window.scrollTo(0, top);
      }, y);
      await page.keyboard.press('Shift+Tab');
      const option = joinPage.voteGroup(0).locator('label:has(:focus)');
      // Without a chip between them, the first date's option comes right before.
      await expect(option).toHaveCount(1);
      const box = await boxOf(option);
      const bar = await boxOf(joinPage.setAllControls);
      if (box.y < bar.y + bar.height && box.y + box.height > bar.y) {
        hidden.push(
          `scrolled by ${String(Math.round(y - start))} px: the option starts at ${String(Math.round(box.y))}, the bar ends at ${String(Math.round(bar.y + bar.height))}`,
        );
      }
    }
    return hidden;
  }

  for (const size of ['phoneSmall', 'desktop'] as const) {
    test(`${size}: never hides the option that Shift+Tab reaches`, async ({ page }) => {
      const joinPage = await openVotePage(page, size);

      expect(await optionsHiddenByTheBar(page, joinPage)).toEqual([]);
    });
  }

  test('never hides the option that Shift+Tab reaches after a failed "Set all"', async ({
    page,
  }) => {
    const joinPage = await openVotePage(page, 'phoneSmall');
    await page.route('**/vote?*', (route) => route.abort('internetdisconnected'), { times: 1 });
    await joinPage.setAllControls.getByRole('button', { name: 'Set all: No', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    expect(await optionsHiddenByTheBar(page, joinPage)).toEqual([]);
  });

  test('scrolls away with the page with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const joinPage = await openVotePage(page, 'phone');

    await joinPage.voteGroup(2).scrollIntoViewIfNeeded();
    await expect(joinPage.voteGroup(2)).toBeInViewport();

    await expect(joinPage.setAllControls).not.toBeInViewport();
  });
});
