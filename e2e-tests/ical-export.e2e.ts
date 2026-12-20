import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { EditPage, JoinPage, OpponentPage } from './pages';

async function assertCalendarDownload(
  page: Page,
  link: {
    click(): Promise<void>;
    getAttribute(name: string): Promise<string | null>
  },
): Promise<string> {
  const href = (await link.getAttribute('href')) ?? '';
  expect(href)
    .toMatch(/\/calendar\.ics(\?token=.*)?$/);

  // Clicking must trigger a real browser download, not an HTMX-swapped page
  // render: the export link opts out of the layout's hx-boost so the browser
  // honours the Content-Disposition attachment header.
  const downloadPromise = page.waitForEvent('download');
  await link.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename())
    .toMatch(/\.ics$/);

  const response = await page.request.get(href);
  expect(response.status())
    .toBe(200);
  expect(response.headers()['content-type'])
    .toContain('text/calendar');
  const disposition = response.headers()['content-disposition'] ?? '';
  expect(disposition)
    .toMatch(/^attachment; filename=".+\.ics"$/);

  const body = await response.text();
  expect(body)
    .toContain('BEGIN:VCALENDAR');
  expect(body)
    .toContain('BEGIN:VEVENT');
  expect(body)
    .toContain('X-ALT-DESC;FMTTYPE=text/html:');
  expect(body.replace(/\r\n /g, ''))
    .toContain('<a href=');
  return body;
}

test.describe('Calendar export', () => {
  test('edit page serves a downloadable .ics when dates are votable', async ({page}) => {
    await EditPage.createSession(page, ['2027-01-14T20:00']);

    const editPage = new EditPage(page);
    await expect(editPage.exportCalendarLink)
      .toBeVisible();
    await expect(page)
      .toBeAccessible();

    await assertCalendarDownload(page, editPage.exportCalendarLink);
  });

  test('edit page hides the export link when no dates are proposed', async ({page}) => {
    await EditPage.createSession(page);

    const editPage = new EditPage(page);
    await expect(editPage.exportCalendarLink)
      .toHaveCount(0);

    await expect(page)
      .toBeAccessible();
  });

  test('join vote page serves the same downloadable .ics', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);
    await joinPage.join('Alice');
    await expect(joinPage.voteHeading)
      .toBeVisible();

    await expect(joinPage.exportCalendarLink)
      .toBeVisible();
    await expect(page)
      .toBeAccessible();

    await assertCalendarDownload(page, joinPage.exportCalendarLink);
  });

  test('join page\'s Confirmed view serves a file holding only the confirmed date', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00', '2027-01-15T20:00']);

    // The opponent captain accepts the first date, then the organizer confirms it.
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);
    const editPage = new EditPage(page);
    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toContainText('Confirmed');

    const joinPage = await new JoinPage(page)
      .goto(session.homeHref);
    await expect(joinPage.confirmedInfo)
      .toBeVisible();
    await expect(joinPage.exportCalendarLink)
      .toBeVisible();
    await expect(page)
      .toBeAccessible();

    const body = await assertCalendarDownload(page, joinPage.exportCalendarLink);
    expect(body.match(/BEGIN:VEVENT/g))
      .toHaveLength(1);
    expect(body)
      .toContain('DTSTART;TZID=Europe/Zurich:20270114T200000');
    expect(body.replace(/\r\n /g, ''))
      .not
      .toContain('vote-');
  });

  test('join calendar export rejects a bad invitation token', async ({page}) => {
    const {session} = await EditPage.createSession(page, ['2027-01-14T20:00']);

    const response = await page.goto(`/join/${session.id}/home/calendar.ics?token=WRONG`);
    expect(response?.status())
      .toBe(403);
    await expect(page.getByRole('alert'))
      .toContainText('Invalid or missing invitation token');

    await expect(page)
      .toBeAccessible();
  });

  test('join calendar export returns 404 for an unknown session', async ({page}) => {
    const response = await page.goto('/join/nonexistent/home/calendar.ics?token=whatever');
    expect(response?.status())
      .toBe(404);
    await expect(page.getByRole('heading', {name: 'Error', level: 1}))
      .toBeVisible();

    await expect(page)
      .toBeAccessible();
  });
});
