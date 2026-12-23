// Draws extension/icons/ from the SVGs in this folder.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const here = import.meta.dirname;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || chromium.executablePath() });
const page = await browser.newPage();
for (const size of [16, 32, 48, 128]) {
  const svg = readFileSync(join(here, size > 32 ? 'icon.svg' : 'icon-small.svg'), 'utf8');
  // The Chrome Web Store asks for 16 clear pixels around the 128 pixel icon.
  const padding = size === 128 ? 16 : 0;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body { margin: ${padding}px } svg { display: block; width: ${size - 2 * padding}px }</style>${svg}`);
  await page.screenshot({ path: join(here, `../extension/icons/${size}.png`), omitBackground: true });
}
await browser.close();
