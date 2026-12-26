// `node scripts/screenshot.mjs <url | html-file> <out-dir> [name]` — full-page
// screenshots at 320, 390 and 1280 px wide, for looking at a page or prototype.
// 320 px: is anything cut off? 390 and 1280 px: does it look right?
//
// Writes `<out-dir>/<name>-<width>.png` per width and prints the paths. `name` defaults to the file's basename or the URL path. Certificate
// errors are ignored so the dev server's locally generated cert works.
//
// ponytail: fixed widths; take them from the command line if another set is ever needed.

import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { viewports } from '../e2e-tests/viewports.ts';

const sizes = [viewports.phoneSmall, viewports.phone, viewports.desktop];

function fail(message) {
  console.error(`screenshot: ${message}`);
  process.exit(1);
}

function defaultName(target, url) {
  if (url.protocol === 'file:') {
    return path.basename(target, path.extname(target));
  }
  return url.pathname.split('/').filter(Boolean).join('-') || 'index';
}

async function main() {
  const [target, outDir, name] = process.argv.slice(2);
  if (target === undefined || outDir === undefined) {
    fail('usage: node scripts/screenshot.mjs <url | html-file> <out-dir> [name]');
  }
  const url = existsSync(target) ? pathToFileURL(path.resolve(target)) : new URL(target);
  const prefix = name ?? defaultName(target, url);
  await mkdir(outDir, { recursive: true });

  const browser = await chromium.launch();
  try {
    for (const viewport of sizes) {
      const page = await browser.newPage({
        viewport,
        ignoreHTTPSErrors: true,
      });
      await page.goto(url.href, { waitUntil: 'networkidle' });
      const file = path.join(outDir, `${prefix}-${viewport.width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(file);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
