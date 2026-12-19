import { expect, test } from './fixtures';
import { EditPage, OpponentPage } from './pages';
import { isoToLocaleDateTokens } from './pages/locale-tokens';
import { setViewport, viewports } from './viewports';

// The session's anchor is the scraped fixture match (14.01.2027, the
// createSession default), so the generator's
// `[max(today, anchor − 8w), anchor + 4w]` window reaches ~5 months ahead of
// today (env 2026-09) — wide enough to produce 10+ future candidates for any
// weekday + time pattern we feed.
// ponytail: the count is wall-clock dependent on the lower bound, so the
// assertions here check the live `toast.count === list.count` invariant
// instead of nailing the absolute date list.

// Two NON-adjacent weekdays (Wednesday 3, Saturday 6): every blank row
// (Mon/Tue/Thu/Fri/Sun) sits next to, between, or beyond a filled one, so any
// date leaking out of a blank row breaks the exact-weekday assertion below.
const TUPLES = [
  {weekday: 6, time: '08:00 pm'}, // Saturday 20:00 in en-US
  {weekday: 3, time: '07:30 pm'}, // Wednesday 19:30 in en-US
] as const;

const expectedByWeekday = new Map<number, {
  hour: number;
  minute: number
}>(
  TUPLES.map(({weekday, time}): [
    number, {
      hour: number;
      minute: number
    }
  ] => [weekday, hourMinute(time)]),
);

function hourMinute(ampmTime: string): {
  hour: number;
  minute: number
}
{
  const match = /^(\d{1,2}):(\d{2}) (am|pm)$/i.exec(ampmTime);
  if (match === null) {
    throw new Error(`generator test times must be 'hh:mm am/pm', got '${ampmTime}'`);
  }
  const hourText = match[1] ?? '0';
  const minuteText = match[2] ?? '0';
  const ampm = match[3] ?? 'am';
  const hour = (Number(hourText) % 12) + (ampm.toLowerCase() === 'pm' ? 12 : 0);
  return {hour, minute: Number(minuteText)};
}

// ISO weekday (1=Mon .. 7=Sun) derived from a parsed Date. The display text
// prefixes the short weekday label ("Mo, " …), but the assertion needs the
// date itself to stay ground truth; the filled times (19:30 / 20:00) sit far
// enough from midnight that the parse's implicit local timezone cannot roll
// the weekday over.
function isoWeekday(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

// Strips the weekday-label prefix ("Mo, ", "Tu, ", …) the Proposed Date
// display now carries, leaving a date-only string `Date` can parse.
function stripWeekdayPrefix(displayText: string): string {
  return displayText.replace(/^[A-Za-z]{2}, /, '');
}

// The from/to window is bounded below by max(today, anchor − 8w), so a fixed
// ISO string rots the day the wall clock passes it (2026-09-01 did). Build the
// fill values relative to today, anchored at local noon to dodge UTC day-roll.
function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1)
    .padStart(2, '0');
  const day = String(d.getDate())
    .padStart(2, '0');
  return `${y}-${m}-${day}`;
}

const FROM = isoDate(1); // tomorrow
const TO = isoDate(22); // ~3 weeks after FROM

test.describe('Proposed Date Generator', () => {
  test('generates the matching datetimes, dedupes re-submissions, and keeps deletion in sync',
    async ({
             page,

           }) => {
      // The heaviest test in the suite: scrape session + three a11y scans + two
      // submissions + a deletion. Runs ~8s of the default 10s budget in
      // isolation, so under full-suite parallel contention (91 tests) axe's
      // scan can exceed it. Tripled to 30s.
      test.slow();

      await EditPage.createSession(page);
      const editPage = new EditPage(page);

      await expect(editPage.status)
        .toContainText('Draft');

      // Open generator form: a11y green before any submission so regressions in
      // the new section surface first.
      await expect(page)
        .toBeAccessible();

      // The fixed Monday–Sunday grid ships as seven time inputs (each with a
      // time-only picker trigger), the two From/To picker buttons, and exactly
      // one submit button.
      await expect(editPage.generateTimeInputs)
        .toHaveCount(7);
      await expect(editPage.generateTimePickerButtons)
        .toHaveCount(7);
      await expect(editPage.generateForm.getByRole('button'))
        .toHaveCount(10);

      await editPage.generateProposedDates([...TUPLES]);

      // Success toast carries the localized, server-computed count. Reading the
      // number from the rendered text grounds the subsequent list assertions in
      // the same value the handler actually emitted — "Added by user" rather
      // than "any number > 0".
      const successToast = page.getByRole('paragraph')
        .filter({hasText: /\d+ dates? added/});
      await expect(successToast)
        .toBeVisible();
      const toastText = (await successToast.textContent()) ?? '';
      const toastMatch = /(\d+) dates? added/.exec(toastText);
      expect(toastMatch)
        .not
        .toBeNull();
      const addedCount = Number(toastMatch?.[1]);
      expect(Number.isInteger(addedCount))
        .toBe(true);
      expect(addedCount)
        .toBeGreaterThan(0);

      // Generated dates appear in the regular #proposed-date-list. The toast
      // count must match the visible list count exactly so a regression that
      // drops datetimes on the floor (or duplicates them) fails this test.
      const items = editPage.proposedDateRows;
      await expect(items)
        .toHaveCount(addedCount);

      const displays = await items.allTextContents();
      expect(displays)
        .toHaveLength(addedCount);
      // Each row must render an actual datetime in the en-US locale shape —
      // not just whatever's left over from another element.
      for (const text of displays) {
        expect(text)
          .toMatch(/\d{1,2}:\d{2}\s*(AM|PM)/i);
      }
      // Two equal proposals would surface as duplicate text — fail loudly.
      expect(new Set(displays).size)
        .toBe(displays.length);

      // Every generated date must land on exactly one of the two filled
      // weekdays at exactly the typed time. A date slipping out of any of the
      // five blank rows (Mon/Tue/Thu/Fri/Sun) fails the weekday map lookup.
      const dateTexts = await editPage.proposedDateDisplays();
      expect(dateTexts)
        .toHaveLength(addedCount);
      for (const dateText of dateTexts) {
        // Node's en-US rendering is "Tu, Sep 30, 2026, 7:30 PM" (older ICU:
        // "… at 7:30 PM"), so drop the weekday prefix and normalise the
        // separator before parsing the date-only text; trailing button labels
        // never reach this string.
        const date = new Date(stripWeekdayPrefix(dateText)
          .replace(' at ', ', '));
        expect(Number.isNaN(date.getTime()))
          .toBe(false);
        const expected = expectedByWeekday.get(isoWeekday(date));
        expect(expected)
          .toBeDefined();
        if (expected === undefined) {
          continue;
        }
        expect([date.getHours(), date.getMinutes()])
          .toEqual([expected.hour, expected.minute]);
      }
      // The two filled weekdays are the ONLY weekdays present — the blank rows
      // produced no Proposed Dates.
      expect([
        ...new Set(
          dateTexts.map((t) => isoWeekday(new Date(stripWeekdayPrefix(t)
            .replace(' at ', ', ')))),
        ),
      ].sort((a, b) => a - b))
        .toEqual([...expectedByWeekday.keys()].sort((a, b) => a - b));

      // Status flips Draft → Voting once a date is on the list.
      await expect(editPage.status)
        .toContainText('Voting');

      await expect(page)
        .toBeAccessible();

      // Re-submitting the same tuples dedupes against existingStarts: no DB
      // write, list unchanged, inline empty-result message rendered, no toast.
      await editPage.generateProposedDates([...TUPLES]);
      await expect(page.getByText('No dates were added.'))
        .toBeVisible();
      await expect(successToast)
        .toHaveCount(0);
      await expect(items)
        .toHaveCount(addedCount);
      const displaysAfter = await items.allTextContents();
      expect(displaysAfter)
        .toEqual(displays);

      // Generated Proposed Dates still flow through the existing deletion
      // buttons + confirm dialog — covering issue 03's "no regression on
      // existing list controls" expectation.
      await editPage.deleteProposedDate(0);
      await expect(items)
        .toHaveCount(addedCount - 1);
    });

  test('shows each weekday as one row with its time and venue limit side by side, and generates from it on a phone', async ({page}) => {
    // A scrape + a submission + an a11y scan at phone width.
    test.slow();
    await setViewport(page, 'phone');
    const {editPage} = await EditPage.createSession(page);
    const timeInputs = editPage.generateTimeInputs;
    const limitSelects = editPage.generateVenueLimitSelects;
    await expect(timeInputs)
      .toHaveCount(7);
    await expect(limitSelects)
      .toHaveCount(7);
    // Every control is named with its weekday.
    await expect(editPage.generateForm.getByRole('textbox', {name: 'Time (Mo)', exact: true}))
      .toBeVisible();
    await expect(editPage.generateForm.getByRole('combobox', {name: 'Venue match limit (Su)', exact: true}))
      .toBeVisible();
    // "Time" and the limit are named once, as column headers; no help sentence.
    await expect(editPage.generateForm.getByText('Time', {exact: true}))
      .toHaveCount(1);
    await expect(editPage.generateForm.getByText('Venue match limit', {exact: true}))
      .toHaveCount(1);
    await expect(page.getByText(/days without a time are skipped/))
      .toHaveCount(0);

    // Seven distinct rows; in each, the limit sits on the same line, right of the time.
    const rows = await editPage.generateForm.getByRole('listitem')
      .evaluateAll((items) => items.map((item) => {
        const time = item.querySelector('input')?.getBoundingClientRect();
        const limit = item.querySelector('select')?.getBoundingClientRect();
        return {timeTop: Math.round(time?.top ?? 0), timeRight: Math.round(time?.right ?? 0),
          limitTop: Math.round(limit?.top ?? -1), limitLeft: Math.round(limit?.left ?? 0)};
      }));
    expect(rows)
      .toHaveLength(7);
    expect(new Set(rows.map((row) => row.timeTop)).size)
      .toBe(7);
    for (const row of rows) {
      expect(row.limitTop)
        .toBe(row.timeTop);
      expect(row.limitLeft)
        .toBeGreaterThan(row.timeRight);
    }
    // Fits 390 px without horizontal scrolling.
    expect(await page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(viewports.phone.width);

    // Generate through the grid, one row with a venue limit.
    await editPage.generateTimeInput(5)
      .fill('08:00 pm');
    await editPage.generateForm.getByRole('combobox', {name: 'Venue match limit (Sa)', exact: true})
      .selectOption('2');
    await editPage.generateSubmitButton.click();
    await expect(page.getByRole('status')
      .filter({hasText: /\d+ dates? added/}))
      .toBeVisible();
    await expect(editPage.proposedDateRows)
      .not
      .toHaveCount(0);
    await expect(page)
      .toBeAccessible();
  });

  test('hides both date-creation forms while Confirmed and restores them after reopening', async ({page}) => {
    const {editPage, session} = await EditPage.createSession(page, ['2026-09-20T20:00']);

    // In Voting, both ways to propose dates are available behind "Add dates".
    await editPage.openAddDates();
    await expect(editPage.proposedDateTimeInput)
      .toBeVisible();
    await expect(page.getByRole('button', {name: 'Generate', exact: true}))
      .toBeVisible();

    // The opponent captain accepts the date before the organizer
    // confirms it.
    const opponentPage = new OpponentPage(page);
    await opponentPage.goto(session.opponentCaptainHref);
    await opponentPage.toggleAccepted(0);

    await editPage.goto(session.editUrl);
    await editPage.confirmDate(0);
    await expect(editPage.status)
      .toContainText('Confirmed');

    // Confirming closes both ways to create another Proposed Date.
    await expect(editPage.proposedDateTimeInput)
      .toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Generate', exact: true}))
      .toHaveCount(0);
    await expect(editPage.reopenButton())
      .toBeVisible();

    await expect(page)
      .toBeAccessible();

    await editPage.goto(session.editUrl);

    await expect(editPage.proposedDateTimeInput)
      .toHaveCount(0);
    await expect(page.getByRole('button', {name: 'Generate', exact: true}))
      .toHaveCount(0);

    await editPage.reopen();

    await expect(editPage.status)
      .toContainText('Voting');
    await editPage.openAddDates();
    await expect(editPage.proposedDateTimeInput)
      .toBeVisible();
    await expect(page.getByRole('button', {name: 'Generate', exact: true}))
      .toBeVisible();
    await expect(editPage.generateTimeInputs)
      .toHaveCount(7);
    await expect(page)
      .toBeAccessible();
  });

  test('valid from/to range generates dates within the window', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    // Fill from/to with a valid range inside the allowed window
    // Anchor is the scraped match (2027-01-14), cap is 2027-02-11 (4 weeks after)
    // from=tomorrow, to=FROM+21d — both ≥ today, both ≤ cap until early 2027.
    await editPage.fillFromDate(FROM);
    await editPage.fillToDate(TO);
    await editPage.generateProposedDates([...TUPLES]);

    const successToast = page.getByRole('paragraph')
        .filter({hasText: /\d+ dates? added/});
    await expect(successToast)
      .toBeVisible();

    // The generator echoes the picked window back as en-US locale tokens
    // (MM/dd/yyyy), not ISO strings.
    await expect(editPage.fromDateInput)
      .toHaveValue(isoToLocaleDateTokens('en-US', FROM));
    await expect(editPage.toDateInput)
      .toHaveValue(isoToLocaleDateTokens('en-US', TO));

    const items = editPage.proposedDateRows;
    const count = await items.count();
    expect(count)
      .toBeGreaterThan(0);

    // All generated dates must fall within [from, to]
    const dateTexts = await editPage.proposedDateDisplays();
    const fromDate = new Date(`${FROM}T00:00`);
    const toDate = new Date(`${TO}T23:59`);
    for (const dateText of dateTexts) {
      const date = new Date(stripWeekdayPrefix(dateText)
        .replace(' at ', ', '));
      expect(date.getTime())
        .toBeGreaterThanOrEqual(fromDate.getTime());
      expect(date.getTime())
        .toBeLessThanOrEqual(toDate.getTime());
    }
  });

  test('from before today shows error and no dates added', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    const initialCount = await editPage.proposedDateRows.count();

    // Set from to a date in the past
    await editPage.fillFromDate('2020-01-01');
    await editPage.fillToDate('2026-10-01');
    await editPage.generateProposedDates([...TUPLES]);

    await expect(editPage.fromDateError)
      .toBeVisible();
    await expect(editPage.fromDateError)
      .toContainText('Date must be today or later');
    // The invalid from stays in the field as the submitted en-US token.
    await expect(editPage.fromDateInput)
      .toHaveValue('01/01/2020');

    const finalCount = await editPage.proposedDateRows.count();
    expect(finalCount)
      .toBe(initialCount);
  });

  test('to before or equal to from shows error and no dates added', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    const initialCount = await editPage.proposedDateRows.count();

    // to = today, from = tomorrow: to ≤ from triggers the To error while both
    // stay ≥ today, so the From "today or later" check cannot preempt it.
    const from = isoDate(1);
    const to = isoDate(0);
    await editPage.fillFromDate(from);
    await editPage.fillToDate(to);
    await editPage.generateProposedDates([...TUPLES]);

    await expect(editPage.toDateError)
      .toBeVisible();
    // Both values stay as the submitted en-US tokens, flagged on To.
    await expect(editPage.fromDateInput)
      .toHaveValue(isoToLocaleDateTokens('en-US', from));
    await expect(editPage.toDateInput)
      .toHaveValue(isoToLocaleDateTokens('en-US', to));

    const finalCount = await editPage.proposedDateRows.count();
    expect(finalCount)
      .toBe(initialCount);
  });

  test('to beyond originalMatchDateTime + 4w shows error and no dates added', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    const initialCount = await editPage.proposedDateRows.count();

    // Anchor is the scraped match (2027-01-14), cap is 2027-02-11 (4 weeks after)
    // Set to beyond the cap
    await editPage.fillFromDate(FROM);
    await editPage.fillToDate('2027-03-01');
    await editPage.generateProposedDates([...TUPLES]);

    await expect(editPage.toDateError)
      .toBeVisible();
    await expect(editPage.toDateError)
      .toContainText('at most 4 weeks after the original match');
    // The too-late to stays in the field as the submitted en-US token.
    await expect(editPage.toDateInput)
      .toHaveValue('03/01/2027');

    const finalCount = await editPage.proposedDateRows.count();
    expect(finalCount)
      .toBe(initialCount);
  });

  test('custom from/to with anchor generates within specified range', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    // Narrow window: any 7 consecutive days starting tomorrow (start weekday
    // varies with the wall clock). Anchor is the scraped match (2027-01-14),
    // cap is 2027-02-11 (4 weeks after), so [tomorrow, tomorrow+6] is inside
    // the window. Starting tomorrow (not today) keeps every candidate strictly
    // after "now": the generator drops candidates at or before the current
    // wall-clock time, so a today-anchored window would lose today's own
    // Wed/Sat candidate whenever the test runs after 19:30/20:00.
    const from = isoDate(1);
    const to = isoDate(7);
    await editPage.fillFromDate(from);
    await editPage.fillToDate(to);
    await editPage.generateProposedDates([...TUPLES]);

    const successToast = page.getByRole('paragraph')
        .filter({hasText: /\d+ dates? added/});
    await expect(successToast)
      .toBeVisible();

    const dateTexts = await editPage.proposedDateDisplays();
    const fromDate = new Date(`${from}T00:00`);
    const toDate = new Date(`${to}T23:59`);
    for (const dateText of dateTexts) {
      const date = new Date(stripWeekdayPrefix(dateText)
        .replace(' at ', ', '));
      expect(date.getTime())
        .toBeGreaterThanOrEqual(fromDate.getTime());
      expect(date.getTime())
        .toBeLessThanOrEqual(toDate.getTime());
    }

    // Every 7-day span holds exactly one of each weekday, so exactly one
    // Wednesday (3) and one Saturday (6) are generated on any start day.
    const weekdays: number[] = dateTexts.map((dateText: string): number => isoWeekday(new Date(stripWeekdayPrefix(dateText)
      .replace(' at ', ', '))));
    expect([...new Set(weekdays)].sort((a: number, b: number): number => a - b))
      .toEqual([3, 6]);
  });

  test('row time pickers open via their buttons, step 15 minutes, and write the locale token', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    // Focusing a row input never opens a picker — free typing stays available.
    await editPage.generateTimeInput(0)
      .focus();
    await expect(page.locator('.air-datepicker'))
      .toHaveCount(0);

    // Only the row's own button opens its picker.
    await editPage.generateTimePickerButton(0)
      .click();
    const picker = page.locator('.air-datepicker.-active-');
    await expect(picker)
      .toHaveCount(1);
    await expect(picker)
      .toBeVisible();

    // The picker is time-only: the calendar view is hidden, the minute slider
    // steps in 15-minute increments, the hour slider keeps whole hours.
    await expect(picker.locator('.air-datepicker--content'))
      .toBeHidden();
    await expect(picker.locator('input[name="minutes"]'))
      .toHaveAttribute('step', '15');
    await expect(picker.locator('input[name="hours"]'))
      .toHaveAttribute('step', '1');

    // An empty row opens at the evening default (20:00 / 08:00 PM), not the
    // current wall-clock time, and the input itself stays empty until picked.
    await expect(picker.locator('input[name="hours"]'))
      .toHaveValue('20');
    await expect(picker.locator('input[name="minutes"]'))
      .toHaveValue('0');
    await expect(editPage.generateTimeInput(0))
      .toHaveValue('');

    // Dragging the sliders to a quarter-hour slot writes the en-US 'hh:mm aa'
    // token into the row input (the server grammar accepts it verbatim).
    await picker.locator('input[name="hours"]')
      .fill('10');
    await picker.locator('input[name="minutes"]')
      .fill('30');
    await expect(editPage.generateTimeInput(0))
      .toHaveValue(/^\d{1,2}:\d{2} (am|pm)$/);

    // The open picker's time sliders carry the patched localized aria-labels.
    await expect(page)
      .toBeAccessible();
  });

  test('row inputs stay plain text: typed off-grid times are untouched by the picker', async ({page}) => {
    const {editPage} = await EditPage.createSession(page);

    // Simulate an echoed/validation-error value that is off-grid (19:37 is not
    // a quarter-hour step). Opening and interacting with the picker must never
    // rewrite it — the row keeps whatever the user typed.
    const rowInput = editPage.generateTimeInput(0);
    await rowInput.fill('19:37');
    await editPage.generateTimePickerButton(0)
      .click();
    const picker = page.locator('.air-datepicker.-active-');
    await expect(picker)
      .toBeVisible();
    await expect(rowInput)
      .toHaveValue('19:37');
  });

  test('proposes dates with a chosen venue and shows the venue badge in the list', async ({page}) => {
    // Scrape + generate + an a11y scan: tripled to survive full-suite parallel
    // contention, as with the main generator test.
    test.slow();
    const {editPage} = await EditPage.createSession(page);

    // Pick venue 2 in the generator form; every generated date carries it.
    await editPage.generateVenueSelect.selectOption('2');
    await editPage.generateProposedDates([...TUPLES]);

    const successToast = page.getByRole('paragraph')
        .filter({hasText: /\d+ dates? added/});
    await expect(successToast)
      .toBeVisible();

    const items = editPage.proposedDateRows;
    const count = await items.count();
    expect(count)
      .toBeGreaterThan(0);

    // Each list row's first chip is the venue chip for the chosen venue.
    // (The row's clash/clean chips also carry the generic .chip class, so read
    // the first chip per row.)
    for (let i = 0; i < count; i++) {
      await expect(items.nth(i)
        .locator('.date-chips .chip')
        .first())
        .toContainText('(2)');
    }

    await expect(page)
      .toBeAccessible();
  });

  test('remembers the slate across reload, reformats on locale switch, and survives a votable-toggle swap',
    async ({page}) => {
      // Scrape + generate + reload + locale switch + votable swap: tripled to
      // survive full-suite parallel contention, as with the main generator test.
      test.slow();
      const {editPage} = await EditPage.createSession(page);
      const editUrl = page.url();

      await editPage.generateVenueSelect.selectOption('2');
      await editPage.generateProposedDates([...TUPLES]);

      const successToast = page.getByRole('paragraph')
        .filter({hasText: /\d+ dates? added/});
      await expect(successToast)
        .toBeVisible();

      // Full reload: the generator prefilters the remembered weekday times and
      // venue from localStorage (Saturday 20:00, Wednesday 19:30, venue 2).
      await page.reload();
      await editPage.openAddDates();
      await expect(editPage.generateTimeInput(5))
        .toHaveValue('08:00 pm');
      await expect(editPage.generateTimeInput(2))
        .toHaveValue('07:30 pm');
      await expect(editPage.generateVenueSelect)
        .toHaveValue('2');

      // Same device, different locale: the canonical slate re-renders in 24h.
      await page.goto(`${editUrl}&lang=de-CH`);
      await expect(page.locator('html'))
        .toHaveAttribute('lang', 'de-CH');
      await editPage.openAddDates();
      await expect(editPage.generateTimeInput(5))
        .toHaveValue('20:00');
      await expect(editPage.generateTimeInput(2))
        .toHaveValue('19:30');
      // The venue select keeps its localized accessible label.
      await expect(editPage.generateVenueSelect)
        .toHaveValue('2');

      // A votable-toggle HTMX swap re-renders the (empty server-side) generator;
      // the afterSettle prefill restores the remembered grid.
      await editPage.toggleVotable(0);
      // Wait for the swap, so "Add dates" is opened on the new grid, not the old one.
      await expect(editPage.clipboardStatus)
        .not
        .toBeEmpty();
      await editPage.openAddDates();
      await expect(editPage.generateTimeInput(5))
        .toHaveValue('20:00');
      await expect(editPage.generateTimeInput(2))
        .toHaveValue('19:30');
      await expect(editPage.generateVenueSelect)
        .toHaveValue('2');
    });
});
