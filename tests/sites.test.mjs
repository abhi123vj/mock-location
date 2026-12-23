import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ask, OFF, ON, PLACE, REAL, sleep, start, until } from './helpers.mjs';

let t;
before(async () => { t = await start(); });
after(() => t?.stop());
const RULES = {
  'a.localhost': { mode: 'mock', lat: 35.5, lng: 139.5, accuracy: 9 },
  'b.localhost': { mode: 'real' },
};

test('own place, real location and no location, for open pages too', async () => {
  const [a, sub, b] = [await t.open('a'), await t.open('sub.a'), await t.open('b')];
  await t.set({ sites: RULES });
  assert.deepEqual([await ask(a), await ask(sub), await ask(b)], [35.5, 35.5, REAL.latitude]);
  await t.set({ sites: { ...RULES, 'b.localhost': { mode: 'block' } } });
  assert.equal(await ask(b), 'E1');
  assert.equal(await b.evaluate(async () => (await navigator.permissions.query({ name: 'geolocation' })).state), 'denied');
  await t.set({ sites: {} });
  assert.deepEqual([await ask(a), await ask(b)], [PLACE.lat, PLACE.lat]);
});

test('sites without a rule can keep the real location', async () => {
  await t.set({ sites: { 'a.localhost': RULES['a.localhost'] }, defaultMode: 'real' });
  assert.deepEqual([await ask(await t.open('a')), await ask(await t.open('b'))], [35.5, REAL.latitude]);
  await t.set({ sites: {}, defaultMode: 'mock' });
});

test('frames follow the site in the address bar, even when the page hides it from them', async () => {
  await t.set({ sites: { 'a.localhost': { mode: 'block' }, 'b.localhost': { mode: 'real' } } });
  for (const referrerpolicy of ['', 'no-referrer']) {
    const page = await t.open('a');
    await page.evaluate(([src, policy]) => new Promise((r) => {
      const f = Object.assign(document.createElement('iframe'), { allow: 'geolocation', src, referrerPolicy: policy, onload: r });
      document.body.append(f);
    }), [t.url('b'), referrerpolicy]);
    assert.equal(await ask(page.frames().at(-1)), 'E1', referrerpolicy);
  }
  await t.set({ sites: {} });
});

test('toolbar badge matches what the tab gets', async () => {
  const badge = (page) => t.admin.evaluate(async (url) => {
    for (const tab of await chrome.tabs.query({})) {
      const s = await chrome.tabs.sendMessage(tab.id, { type: 'status' }, { frameId: 0 }).catch(() => null);
      if (s && url.includes(`//${s.host}:`)) return chrome.action.getBadgeText({ tabId: tab.id });
    }
    return null;
  }, page.url());
  for (const p of t.ctx.pages()) if (p !== t.admin) await p.close();
  const [a, b] = [await t.open('a'), await t.open('b')];
  await t.set({ sites: { 'b.localhost': { mode: 'real' } } });
  await until(async () => await badge(b) === 'REAL', 'REAL badge');
  assert.equal(await badge(a), 'ON');
  await t.set({ sites: {} });
  await until(async () => await badge(b) === 'ON', 'ON badge again');
  await t.set(OFF);
  await until(async () => await badge(a) === '', 'no badge');
  await t.set(ON);
});

test('a page cannot read the settings or switch mocking off', async () => {
  const page = await t.open();
  const heard = await page.evaluate(async () => {
    const got = [];
    for (const n of ['mockloc:config', 'mockloc:port', 'mockloc:request']) window.addEventListener(n, () => got.push(n), true);
    window.dispatchEvent(new CustomEvent('mockloc:config', { detail: '{"mode":"real"}' }));
    window.dispatchEvent(new CustomEvent('mockloc:config', { detail: '{"enabled":false}' }));
    const fake = document.createElement('i');
    window.dispatchEvent(new MouseEvent('mockloc:port', { relatedTarget: fake }));
    fake.dispatchEvent(new CustomEvent('mockloc:config', { detail: '{"mode":"real"}' }));
    got.length = 0;
    await new Promise((r) => setTimeout(r, 100));
    return got;
  });
  assert.equal(await ask(page), PLACE.lat);
  await t.set({ config: { ...ON.config, lat: 7 } });
  assert.deepEqual(heard, []);
  assert.equal(await ask(page), 7);
  await t.set(ON);
});

test('document.open() does not detach a page from later changes', async () => {
  await t.set(OFF);
  const page = await t.open();
  await page.evaluate(() => { document.open(); document.write('<p>new'); document.close(); });
  await t.set(ON);
  assert.equal(await ask(page), PLACE.lat);
});

test('a page restored by the back button uses the current setting', async (ctx) => {
  await t.set(OFF);
  const page = await t.open('a');
  await page.evaluate(() => {
    window.addEventListener('pageshow', (e) => {
      window.restored = e.persisted;
      navigator.geolocation.getCurrentPosition((p) => { window.got = p.coords.latitude; });
    });
  });
  await page.goto(t.url('b'));
  await t.set(ON);
  await page.goBack({ waitUntil: 'commit' });
  await sleep(500);
  if (!await page.evaluate(() => window.restored)) { ctx.skip('the browser did not keep the page'); return; }
  assert.equal(await page.evaluate(() => window.got), PLACE.lat);
});
