// Runs the real, unpacked extension in Chromium. Nothing here reaches the
// internet: pages come from a local server and the map and search are stubbed.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const REAL = { latitude: 11.111, longitude: 22.222, accuracy: 33 }; // what a leak looks like
export const PLACE = { lat: 48.85837, lng: 2.294481, accuracy: 25 };
export const ON = { config: { enabled: true, ...PLACE } };
export const OFF = { config: { enabled: false, ...PLACE } };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const until = async (fn, what = 'condition', ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(50);
  }
};

const executable = () => {
  const path = process.env.CHROMIUM_PATH || chromium.executablePath();
  if (!existsSync(path)) throw new Error('No Chromium. Run `npx playwright-core install chromium`, or set CHROMIUM_PATH.');
  return path;
};

export async function start({ profile, extension = process.env.EXTENSION_PATH || join(root, 'extension'), permission = 'granted', setup = ON, fakePrompt = false } = {}) {
  const dir = profile || mkdtempSync(join(tmpdir(), 'mock-location-test-'));
  if (fakePrompt) {
    const copy = join(dir, 'extension-under-test');
    cpSync(extension, copy, { recursive: true });
    cpSync(join(root, 'tests/fake-prompt.js'), join(copy, 'fake-prompt.js'));
    const manifest = JSON.parse(readFileSync(join(copy, 'manifest.json')));
    manifest.content_scripts[0].js.unshift('fake-prompt.js');
    writeFileSync(join(copy, 'manifest.json'), JSON.stringify(manifest));
    extension = copy;
  }
  const server = http.createServer((req, res) => {
    const verify = req.url.startsWith('/verify');
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(verify ? readFileSync(join(root, 'verify/index.html')) : '<!doctype html><title>test</title><body>test');
  });
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();

  const ctx = await chromium.launchPersistentContext(dir, {
    executablePath: executable(),
    headless: false, // Playwright's own headless mode has no extensions; the flag below does
    args: ['--headless=new', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    // Playwright turns the back/forward cache off by default; one test needs it.
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  });
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await ctx.route(/openstreetmap\.org/, (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
  // An empty world, so that the map loads without the internet.
  await ctx.route(/openfreemap\.org/, (route) => route.fulfill({
    headers: { 'access-control-allow-origin': '*' },
    ...(route.request().url().endsWith('/planet')
      ? { json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf'], minzoom: 0, maxzoom: 14 } }
      : { contentType: 'application/x-protobuf', body: '' }),
  }));
  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const id = new URL(worker.url()).host;
  const admin = await ctx.newPage(); // an extension page, to reach chrome.* even when the worker is stopped
  await admin.goto(`chrome-extension://${id}/options.html`);
  // Installing opens the welcome page. Close it, so that it can't become the active tab later.
  if (!profile) {
    const welcome = await until(() => ctx.pages().find((p) => p.url().endsWith('/welcome.html')), 'the welcome page');
    await welcome.close();
  }
  const cdp = await ctx.browser()?.newBrowserCDPSession() ?? await ctx.newCDPSession(admin);

  const t = {
    ctx, id, port, admin, dir, cdp,
    url: (host = 'a', path = '/') => `http://${host}.localhost:${port}${path}`,
    set: async (values) => { await admin.evaluate((v) => chrome.storage.local.set(v), values); await sleep(120); },
    get: (keys) => admin.evaluate((k) => chrome.storage.local.get(k), keys),
    // 'granted' | 'denied' | 'prompt', like the site settings page
    permit: (setting, host = 'a') => cdp.send('Browser.setPermission', {
      permission: { name: 'geolocation' }, setting, origin: `http://${host}.localhost:${port}`,
    }),
    open: async (host = 'a', path = '/') => {
      const page = await ctx.newPage();
      await page.goto(t.url(host, path));
      return page;
    },
    popup: async (over) => {
      const page = await ctx.newPage();
      await page.setViewportSize({ width: 380, height: 600 });
      await page.goto(`chrome-extension://${id}/popup.html`);
      if (over) { await over.bringToFront(); await page.reload(); } // reads `over` as the active tab
      await page.waitForFunction(() => document.querySelector('#tab-text').textContent && document.querySelector('#map-loading').hidden);
      return page;
    },
    stop: async ({ keep = false } = {}) => {
      await ctx.close();
      server.closeAllConnections();
      server.close();
      if (!keep) rmSync(dir, { recursive: true, force: true });
    },
  };
  await ctx.setGeolocation(REAL);
  for (const host of ['a', 'b', 'sub.a']) await t.permit(permission, host);
  if (setup) await t.set(setup);
  return t;
}

// Runs in the page. Resolves to a latitude, 'E<code>', or 'none' after 3 s.
export const ask = (target, { via = 'window', ms = 3000 } = {}) => target.evaluate(([v, limit]) => new Promise((resolve) => {
  const win = v === 'window' ? window : v === 'frame0' ? window[0] : document.querySelector('iframe').contentWindow;
  setTimeout(() => resolve('none'), limit);
  win.navigator.geolocation.getCurrentPosition((p) => resolve(p.coords.latitude), (e) => resolve(`E${e.code}`));
}), [via, ms]);

// Starts a watch in the page and collects what it is given in window.seen.
export const watch = (target) => target.evaluate(() => {
  window.seen = [];
  window.watchId = navigator.geolocation.watchPosition((p) => seen.push(p.coords.latitude), (e) => seen.push(`E${e.code}`));
});
export const seen = (target) => target.evaluate(() => window.seen);
