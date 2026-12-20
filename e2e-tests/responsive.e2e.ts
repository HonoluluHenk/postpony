import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, OpponentPage, ScrapePage, StartPage } from './pages';
import { setViewport, viewportNames } from './viewports';

const PHONE_VIEWPORT = {width: 375, height: 667};

// Asserts the element's full bounding box lies inside the viewport, i.e. it is
// not clipped at the page edge. scrollIntoView handles vertical page scroll
// (e.g. after an HTMX swap focuses a section further down the page) and
// centers the element so a sub-pixel boundary doesn't leave a sliver outside
// the viewport bottom.
async function expectFullyInViewport(locator: Locator): Promise<void> {
  await locator.evaluate((el) => {
    el.scrollIntoView({block: 'center', inline: 'nearest'});
  });
  const fullyVisible = await locator.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.left >= 0
      && rect.top >= 0
      && rect.right <= window.innerWidth
      && rect.bottom <= window.innerHeight;
  });
  expect(fullyVisible)
    .toBe(true);
}

// Asserts the child's bounding box lies entirely within the parent's, i.e. the
// child is not clipped by an ancestor's overflow.
async function expectFullyWithin(parent: Locator, child: Locator): Promise<void> {
  const childBox = await child.boundingBox();
  const parentBox = await parent.boundingBox();
  if (!childBox || !parentBox) {
    throw new Error('element has no bounding box');
  }
  expect(childBox.x)
    .toBeGreaterThanOrEqual(parentBox.x);
  expect(childBox.y)
    .toBeGreaterThanOrEqual(parentBox.y);
  expect(childBox.x + childBox.width)
    .toBeLessThanOrEqual(parentBox.x + parentBox.width);
  expect(childBox.y + childBox.height)
    .toBeLessThanOrEqual(parentBox.y + parentBox.height);
}

// Asserts the element renders its full text without horizontal truncation
// (scrollWidth <= clientWidth). A nowrap/ellipsis style hides the overflowing
// text, making scrollWidth exceed clientWidth. Polls so the layout can settle
// (fonts, HTMX swap) before the check runs.
async function expectNotHorizontallyTruncated(locator: Locator): Promise<void> {
  await locator.scrollIntoViewIfNeeded();
  await expect.poll(async () => locator.evaluate((el) => el.scrollWidth <= el.clientWidth))
    .toBe(true);
}

test.describe('Responsive Layout', () => {
  test('phone viewport: no horizontal overflow, wrapped header, vote dots, reachable invite links', async ({page}) => {
    await page.setViewportSize(PHONE_VIEWPORT);
    const {editPage, session} = await EditPage.createSession(page, ['2027-01-14T20:00']);
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });

    // No horizontal page overflow: nothing is clipped at the page edge.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);

    // Header reflows below 600px: the page title wraps onto its own line
    // instead of being clipped between the logo and the language buttons.
    await expect(editPage.heading)
      .toBeVisible();
    const logoBox = await page.getByAltText('PostPony')
      .boundingBox();
    const titleBox = await editPage.heading.boundingBox();
    if (!logoBox || !titleBox) {
      throw new Error('header logo or title has no bounding box');
    }
    expect(titleBox.y)
      .toBeGreaterThan(logoBox.y);

    // The vote-dot count renders inline and is not clipped on phones.
    await expect(editPage.voteDotCount(0))
      .toBeVisible();
    await expectFullyInViewport(editPage.voteDotCount(0));

    // Invitation links wrap and stay reachable; copy buttons are clickable.
    await expectFullyInViewport(editPage.homeInviteLink);
    await expectFullyInViewport(editPage.homeCopyButton());
    await expect(editPage.homeCopyButton())
      .toBeEnabled();

    // The opponent captain's own team-invite link stays reachable on his page
    // at the phone width; return to the editor afterwards.
    const opponentPage = await new OpponentPage(page)
      .goto(session.opponentCaptainHref);
    await expectFullyInViewport(opponentPage.teamInviteLink);
    await expectFullyInViewport(opponentPage.teamInviteCopyButton);
    await expect(opponentPage.teamInviteCopyButton)
      .toBeEnabled();
    await editPage.goto(session.editUrl);

    // The row actions stay reachable.
    await expect(editPage.hideButton(0))
      .toBeVisible();
    await expectFullyInViewport(editPage.hideButton(0));
  });

  test('phone viewport: vote-dot page stays accessible', async ({page}) => {
    await page.setViewportSize(PHONE_VIEWPORT);
    await EditPage.createSession(page, ['2027-01-14T20:00']);

    await expect(page)
      .toBeAccessible();
  });
});

// The edit page renders the redesigned week rail + sticky sidebar at every
// breakpoint; nothing may push the page wider than the viewport.
test.describe('Edit page horizontal overflow', () => {
  for (const name of viewportNames) {
    test(`edit page has no horizontal overflow at the ${name} viewport`, async ({page}) => {
      await setViewport(page, name);
      await EditPage.createSession(page, ['2027-01-14T20:00', '2027-01-21T18:30']);

      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
        .toBe(true);

      await expect(page)
        .toBeAccessible();
    });
  }
});

// The vote-dot count is the inline "N/M voted" indicator in each date row. On a
// phone it must stay fully inside the viewport — a horizontal cut-off here means
// the rail overflows the layout.
test.describe('Vote-dot count on phone', () => {
  test('phone viewport: the vote-dot count of the first row is fully inside the viewport', async ({
                                                                                                    page,

                                                                                                  }) => {
    await setViewport(page, 'phone');
    const {editPage} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const count = editPage.voteDotCount(0);
    await expect(count)
      .toBeVisible();
    await expectFullyInViewport(count);

    // No horizontal page overflow, so the count stays on-screen without any
    // horizontal scrolling.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);

    await expect(page)
      .toBeAccessible();
  });
});

// A clean date sorts first (both check chips) and a clashing date follows
// (clash chip), so one session covers both chip states.
test.describe('Proposed date row full visibility', () => {
  for (const name of ['tablet', 'phone'] as const) {
    test(`proposed date row shows the full date and all chips at the ${name} viewport`, async ({page}) => {
      await setViewport(page, name);
      const {editPage} = await EditPage.createSession(page, ['2027-01-23T18:00', '2027-01-30T12:00']);

      // Full date text of the first Proposed Date is visible, not truncated to
      // an ellipsis and not clipped at the row edge.
      const firstRow = editPage.proposedDateRows.nth(0);
      const dateCell = firstRow.locator('.date-cell');
      await expect(dateCell)
        .toBeVisible();
      await expectNotHorizontallyTruncated(dateCell);
      await expectFullyWithin(firstRow, dateCell);

      // Venue and Opponent Captain state stay inside the clean row.
      const opponentState = firstRow.getByText('Opponent captain: not accepted yet', {exact: true});
      await expect(opponentState)
        .toBeVisible();
      await expectFullyWithin(firstRow, opponentState);

      // The clashing date's error chip is visible on its row too.
      const clashRow = editPage.proposedDateRows.nth(1);
      await expect(clashRow)
        .toHaveClass(/clash-row/);
      await expect(clashRow.getByText('Team schedule clash (away): 1:00 PM vs Bern', {exact: true}))
        .toBeVisible();
      await expectFullyWithin(clashRow, clashRow.getByText('Team schedule clash (away): 1:00 PM vs Bern', {exact: true}));

      await expect(page)
        .toBeAccessible();
    });
  }
});

// The Opponent page's clash chip carries the Organizer page's long prefix;
// in German it must still fit its row on a phone.
test('the Opponent page\'s German clash chip fits its row at the phone viewport', async ({page}) => {
  await setViewport(page, 'phone');
  // 30.01.2027 clashes with Thun vs Bern (13:00) on the Opponent Captain's side.
  const {session, editPage} = await EditPage.createSession(page, ['2027-01-30T12:00']);
  // A clashing date arrives auto-deselected; re-enable it so it reaches the opponent poll.
  await editPage.toggleVotable(0);
  await expect(editPage.hideButton(0))
    .toBeVisible();

  const germanUrl = new URL(session.opponentCaptainHref, page.url());
  germanUrl.searchParams.set('lang', 'de-CH');
  const opponentPage = await new OpponentPage(page)
    .goto(germanUrl.toString());
  const clashRow = page.getByRole('group', {name: 'Überschneidung'});
  const chip = clashRow.getByText('Überschneidung im Team-Spielplan (Gast): 13:00 gegen Bern', {exact: true});
  await expect(chip)
    .toBeVisible();
  await expectFullyWithin(opponentPage.dateRows.nth(0), chip);
  await expectNoHorizontalOverflow(page);

  await expect(page)
    .toBeAccessible();
});

// The Organizer's German all-clear chip sits beside a "not checked" Venue
// Occupancy chip; both must fit the row on a phone (ticket 41).
test('the Organizer\'s German all-clear chip fits its row beside a "not checked" chip at the phone viewport', async ({page}) => {
  await setViewport(page, 'phone');
  // A championship without a season ("Sommerliga") has no window to scrape
  // the home club's matches in, so Venue Occupancy is never checked.
  await page.goto('/create/scrape/matches?championship=Sommerliga&group=219397&teamtable=1732193'
                  + '&teamName=Ostermundigen&groupName=O40%201.%20Liga&leagueName=Sommerliga');
  await Promise.all([
    page.waitForURL(/\/edit\/.+/),
    new ScrapePage(page).selectButton('14.01.2027')
      .click(),
  ]);
  const editPage = new EditPage(page);
  await editPage.addProposedDate('2027-01-23T18:00');
  await expect(editPage.proposedDateRows)
    .toHaveCount(1);
  const germanUrl = new URL(page.url());
  germanUrl.searchParams.set('lang', 'de-CH');
  await page.goto(germanUrl.toString());
  const row = editPage.proposedDateRows.nth(0);
  const clean = row.getByText('Keine anderen Spiele', {exact: true});
  const notChecked = row.getByText('Belegung am Austragungsort: nicht geprüft', {exact: true});
  await expect(clean)
    .toBeVisible();
  await expect(notChecked)
    .toBeVisible();
  await expectFullyWithin(row, clean);
  await expectFullyWithin(row, notChecked);
  await expectNoHorizontalOverflow(page);

  await expect(page)
    .toBeAccessible();
});

// The invitation link row must not push the copy-to-clipboard button (or the
// page) past the phone viewport edge. The redesign lets the link text wrap and
// the copy icon drop onto its own line, so the invariant is reachability + no
// horizontal overflow rather than a shared vertical band.
test.describe('Invitation link row on phone', () => {
  test('copy buttons stay reachable and nothing overflows the viewport', async ({page}) => {
    await setViewport(page, 'phone');
    const {editPage} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    for (const linkAndBtn of [
      [editPage.homeInviteLink, editPage.homeCopyButton()],
    ] as const)
    {
      const [link, copyBtn] = linkAndBtn;
      // Both controls stay fully inside the phone viewport.
      await expectFullyInViewport(link);
      await expectFullyInViewport(copyBtn);
      await expect(copyBtn)
        .toBeEnabled();
    }

    // No horizontal page overflow: the nowrap link row must not push the
    // copy button (or the page) past the viewport edge.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
      .toBe(true);

    await expect(page)
      .toBeAccessible();
  });
});

async function leftAndRight(locator: Locator): Promise<{ left: number; right: number }> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error('element has no bounding box');
  }
  return {left: box.x, right: box.x + box.width};
}

// One left edge (docs/ux-guidelines.md): the header and footer sit in the
// page's content column, so logo, page title, first content and footer start
// at the same x, and the language select ends where the content ends.
async function expectOneLeftEdge(page: Page, title: Locator, firstContent: Locator): Promise<void> {
  const main = await leftAndRight(page.getByRole('main'));
  const banner = page.getByRole('banner');
  const edges = [
    await leftAndRight(banner.getByAltText('PostPony')),
    await leftAndRight(title),
    await leftAndRight(firstContent),
    await leftAndRight(page.getByRole('contentinfo')
      .getByText(/PostPony/)),
  ];
  for (const {left} of edges) {
    expect(left)
      .toBeCloseTo(main.left, 0);
  }
  const languageSelect = await leftAndRight(banner.getByRole('combobox'));
  expect(languageSelect.right)
    .toBeCloseTo(main.right, 0);
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    .toBe(true);
}

test.describe('One left edge', () => {
  test('start page: header, title, action and footer share the content column', async ({page}) => {
    await setViewport(page, 'desktop');
    const startPage = await new StartPage(page)
      .goto();

    await expectOneLeftEdge(page, startPage.heading, startPage.scrapeLink);

    await setViewport(page, 'phone');
    await expectNoHorizontalOverflow(page);
  });

  test('organizer page: header, title, content and footer share the content column', async ({page}) => {
    await setViewport(page, 'desktop');
    const {editPage} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    await expectOneLeftEdge(page, editPage.heading, editPage.bookmarkReminder);

    await setViewport(page, 'phone');
    await expectNoHorizontalOverflow(page);
  });
});
