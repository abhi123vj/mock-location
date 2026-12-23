// Writes screenshots of the real extension to docs/. Unlike the tests, this
// loads the real map from OpenFreeMap, so run it only when the UI changes.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { root, start } from './helpers.mjs';

const out = join(root, 'docs');
mkdirSync(out, { recursive: true });
const config = { enabled: true, lat: 48.85837, lng: 2.294481, accuracy: 20, name: 'Eiffel Tower, Paris' };
const t = await start({ setup: {
  config,
  saved: [{ ...config }, { name: 'Shibuya Crossing', lat: 35.6595, lng: 139.7005, accuracy: 20 }],
  sites: { 'example.com': { mode: 'real' }, 'maps.example.org': { mode: 'mock', lat: 35.6595, lng: 139.7005, accuracy: 20, name: 'Shibuya Crossing' }, 'shop.example': { mode: 'block' } },
} });
await t.ctx.unroute(/openstreetmap\.org/); await t.ctx.unroute(/openfreemap\.org/);
const page = await t.open('a', '/verify');
await page.setViewportSize({ width: 1280, height: 800 });
await page.click('#run');
await page.waitForFunction(() => !document.querySelector('#run').disabled);
await page.screenshot({ path: join(out, 'verify.png') });
for (const scheme of ['light', 'dark']) {
  const popup = await t.popup(page);
  await popup.emulateMedia({ colorScheme: scheme });
  await popup.waitForTimeout(2500);
  const height = await popup.evaluate(() => Math.ceil(document.body.getBoundingClientRect().height));
  console.log(`popup height (${scheme}): ${height}px, the browser's limit is 600`);
  await popup.screenshot({ path: join(out, `popup-${scheme}.png`), clip: { x: 0, y: 0, width: 380, height } });
  await popup.close();
}
await t.admin.setViewportSize({ width: 1280, height: 800 });
await t.admin.reload();
await t.admin.screenshot({ path: join(out, 'settings.png') });
await t.stop();
