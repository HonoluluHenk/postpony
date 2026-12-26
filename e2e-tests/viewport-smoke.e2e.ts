import { boxOf } from './box-of';
import { expect, test } from './fixtures';
import { EditPage, JoinPage } from './pages';
import { setViewport } from './viewports';

test.describe('Edit page viewport smoke', () => {
  for (const name of ['phone', 'tablet', 'desktop'] as const) {
    test(`edit page is accessible at the ${name} viewport`, async ({ page }) => {
      await setViewport(page, name);
      await EditPage.createSession(page, ['2027-01-14T20:00']);
      await expect(page).toBeAccessible();
    });
  }
});

test.describe('Vote page viewport smoke', () => {
  test('vote page is accessible, with every radio label a 44px target, on the smallest phone', async ({
    page,
  }) => {
    await setViewport(page, 'phoneSmall');
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    const labels = joinPage.voteForm.locator('.vote-radio-group').first().locator('label');
    await expect(labels).toHaveCount(3);
    for (const label of await labels.all()) {
      expect((await boxOf(label)).height).toBeGreaterThanOrEqual(44);
    }
    await expect(page).toBeAccessible();
  });

  test("desktop keeps each date's Yes / if necessary / No on one row", async ({ page }) => {
    await setViewport(page, 'desktop');
    const { session } = await EditPage.createSession(page, ['2027-01-14T20:00']);
    const joinPage = await new JoinPage(page).goto(session.homeHref);
    await joinPage.join('Alice');

    const labels = joinPage.voteForm.locator('.vote-radio-group').first().locator('label');
    await expect(labels).toHaveCount(3);
    const tops = await labels.evaluateAll((els) =>
      els.map((el) => Math.round(el.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size).toBe(1);
  });
});
