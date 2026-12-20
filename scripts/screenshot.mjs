// `node scripts/screenshot.mjs <url | html-file> <out-dir> [name]` — full-page
// screenshots at 390 px and 1280 px wide, for looking at a page or prototype.
//
// Writes `<out-dir>/<name>-390.png` and `<name>-1280.png` and prints both
// paths. `name` defaults to the file's basename or the URL path. Certificate
// errors are ignored so the dev server's locally generated cert works.
//
// ponytail: two fixed widths and a fixed 844 px viewport height; take widths
// from the command line if a third one is ever needed.

import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const widths = [390, 1280];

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
    for (const width of widths) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        ignoreHTTPSErrors: true,
      });
      await page.goto(url.href, { waitUntil: 'networkidle' });
      const file = path.join(outDir, `${prefix}-${width}.png`);
      await page.screenshot({ path: file, fullPage: true });
      console.log(file);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
