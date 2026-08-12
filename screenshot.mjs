// Usage: node screenshot.mjs <url> [label]
// Saves to ./temporary screenshots/screenshot-N.png (or screenshot-N-label.png)
// Auto-increments N, never overwrites.

import puppeteer from 'puppeteer';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

const url = process.argv[2];
const label = process.argv[3];

if (!url) {
  console.error('Usage: node screenshot.mjs <url> [label]');
  process.exit(1);
}

const outDir = path.resolve('temporary screenshots');
await mkdir(outDir, { recursive: true });

const existing = await readdir(outDir);
const nums = existing
  .map((f) => f.match(/^screenshot-(\d+)/))
  .filter(Boolean)
  .map((m) => parseInt(m[1], 10));
const next = nums.length ? Math.max(...nums) + 1 : 1;

const filename = label ? `screenshot-${next}-${label}.png` : `screenshot-${next}.png`;
const outPath = path.join(outDir, filename);

const browser = await puppeteer.launch();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(url, { waitUntil: 'networkidle0' });

  // Scroll through the page first, one step per round-trip, so any
  // scroll-triggered reveal animations (IntersectionObserver, etc.)
  // actually get a paint cycle to fire in. A full-page screenshot
  // never scrolls the real viewport, and driving the whole scroll
  // from inside a single page.evaluate() doesn't reliably give the
  // browser a chance to dispatch IntersectionObserver callbacks
  // between jumps — stepping from the Node side does.
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const scrollHeight = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y < scrollHeight; y += 400) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await wait(80);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(300);

  await page.screenshot({ path: outPath, fullPage: true });
  console.log(`Saved ${outPath}`);
} finally {
  await browser.close();
}
