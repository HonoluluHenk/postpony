import { boxOf } from './box-of';
import { expect, test } from './fixtures';

test('boxOf waits until a moving element stands still', async ({ page }) => {
  await page.setContent(`
    <style>
      @keyframes slide { from { margin-left: 0 } to { margin-left: 300px } }
      body { margin: 0 }
      p { width: 50px; animation: slide 500ms linear forwards }
    </style>
    <p>Moving</p>`);

  expect((await boxOf(page.getByText('Moving'))).x).toBe(300);
});
