import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ask, PLACE, REAL, start, until } from './helpers.mjs';

let t;
before(async () => { t = await start(); });
after(() => t?.stop());

// Adds a frame and waits for it, returning its Playwright frame.
const add = async (page, props) => {
  await page.evaluate((p) => new Promise((r) => {
    const f = document.createElement('iframe');
    for (const [k, v] of Object.entries(p)) f.setAttribute(k, v);
    f.onload = r;
    document.body.append(f);
  }), props);
  return page.frames().at(-1);
};

test('same-origin, srcdoc and blob frames', async () => {
  for (const props of [{ src: '/inner' }, { srcdoc: '<p>x' }]) {
    const page = await t.open();
    const frame = await add(page, props);
    assert.equal(await ask(frame), PLACE.lat, JSON.stringify(props));
    assert.equal(await ask(page, { via: 'iframe' }), PLACE.lat, JSON.stringify(props));
  }
  const page = await t.open();
  const src = await page.evaluate(() => URL.createObjectURL(new Blob(['<p>x'], { type: 'text/html' })));
  assert.equal(await ask(await add(page, { src })), PLACE.lat, 'blob');
});

test('a new empty frame, used in the same script that created it', async () => {
  for (const how of ['contentWindow', 'index', 'contentDocument']) {
    const page = await t.open();
    const got = await page.evaluate((h) => new Promise((resolve) => {
      const f = document.createElement('iframe');
      document.body.append(f);
      const win = h === 'index' ? window[window.length - 1] : h === 'contentWindow' ? f.contentWindow : f.contentDocument.defaultView;
      win.navigator.geolocation.getCurrentPosition((p) => resolve(p.coords.latitude), (e) => resolve(`E${e.code}`));
    }), how);
    assert.equal(got, PLACE.lat, how);
  }
});

test('a new empty window, used in the same script that opened it', async () => {
  const page = await t.open();
  const got = await page.evaluate(() => new Promise((resolve) => {
    const win = window.open('about:blank');
    if (!win) { resolve('blocked'); return; }
    win.navigator.geolocation.getCurrentPosition((p) => resolve(p.coords.latitude), (e) => resolve(`E${e.code}`));
  }));
  assert.equal(got, PLACE.lat);
});

test('sandboxed frame without scripts, reached from its parent', async () => {
  for (const via of ['iframe', 'frame0']) {
    const page = await t.open();
    await add(page, { sandbox: 'allow-same-origin', src: '/inner' });
    assert.notEqual(await ask(page, { via }), REAL.latitude, via);
  }
});

test('cross-origin frame: needs allow="geolocation", then gets the mock', async () => {
  const page = await t.open('a');
  assert.equal(await ask(await add(page, { src: t.url('b') })), 'E1');
  assert.equal(await ask(await add(page, { src: t.url('b'), allow: 'geolocation' })), PLACE.lat);
});

test('<geolocation> element gives the mock', async (ctx) => {
  const page = await t.open();
  if (!await page.evaluate(() => 'HTMLGeolocationElement' in window)) { ctx.skip('not in this Chromium'); return; }
  await page.evaluate(() => {
    window.got = [];
    const el = document.createElement('geolocation');
    el.setAttribute('autolocate', '');
    el.addEventListener('location', () => got.push(el.position?.coords.latitude ?? `E${el.error?.code}`));
    document.body.append(el);
  });
  await page.waitForTimeout(700);
  if (!await page.evaluate(() => got.length)) await page.click('geolocation');
  await until(() => page.evaluate(() => got.length), 'the location event');
  assert.deepEqual([...new Set(await page.evaluate(() => got))], [PLACE.lat]);
});
