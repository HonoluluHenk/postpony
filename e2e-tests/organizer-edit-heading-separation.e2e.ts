import { expect, test } from './fixtures';
import { EditPage } from './pages';
import { setViewport } from './viewports';

const MATCHUP = 'Ostermundigen vs Thun';
const ORIGINAL_DATE_TIME = /Jan 14, 2027.*\d{1,2}:\d{2}\s?[AP]M/;
const HEADING_NAME = /Ostermundigen vs Thun.*Jan 14, 2027.*\d{1,2}:\d{2}\s?[AP]M/;

async function expectMatchAndDateSeparated(editPage: EditPage): Promise<void> {
  const heading = editPage.heading;
  const matchup = heading.getByText(MATCHUP, {exact: true});
  const separator = heading.getByText('·', {exact: true});
  const originalDateTime = heading.getByText(ORIGINAL_DATE_TIME);

  await expect(matchup).toBeVisible();
  await expect(separator).toBeVisible();
  await expect(originalDateTime).toBeVisible();

  const matchupBox = await matchup.boundingBox();
  const separatorBox = await separator.boundingBox();
  const dateTimeBox = await originalDateTime.boundingBox();
  if (matchupBox === null || separatorBox === null || dateTimeBox === null) {
    throw new Error('Expected visible heading parts to have bounding boxes');
  }

  const dateStartsOnNewLine = separatorBox.y >= matchupBox.y + matchupBox.height - 1;
  const separatorHasVisibleSpacing = separatorBox.x - (matchupBox.x + matchupBox.width) >= 8;
  expect(dateStartsOnNewLine || separatorHasVisibleSpacing).toBe(true);
  expect(Math.abs(separatorBox.y - dateTimeBox.y)).toBeLessThanOrEqual(1);
}

test('keeps the matchup and original date/time distinct in the edit heading at desktop and phone widths', async ({page}) => {
  await setViewport(page, 'desktop');
  const {editPage} = await EditPage.createSession(page);

  await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
  await expect(editPage.heading).toHaveAccessibleName(HEADING_NAME);
  await expectMatchAndDateSeparated(editPage);

  await setViewport(page, 'phone');
  await expect(page.getByRole('heading', {level: 1})).toHaveCount(1);
  await expect(editPage.heading).toHaveAccessibleName(HEADING_NAME);
  await expectMatchAndDateSeparated(editPage);
  await expect(page).toBeAccessible();
});
