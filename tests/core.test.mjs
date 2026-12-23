import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ask, OFF, ON, PLACE, REAL, seen, sleep, start, until, watch } from './helpers.mjs';

let t;
before(async () => { t = await start(); });
after(() => t?.stop());

test('getCurrentPosition: coordinates, accuracy and shape', async () => {
  const page = await t.open();
  const p = await page.evaluate(() => new Promise((r) => navigator.geolocation.getCurrentPosition((x) => r({
    json: JSON.parse(JSON.stringify(x)), types: [x instanceof GeolocationPosition, x.coords instanceof GeolocationCoordinates],
    age: Date.now() - x.timestamp,
  }))));
  assert.deepEqual(p.types, [true, true]);
  assert.ok(p.age >= 0 && p.age < 1000);
  assert.deepEqual(p.json.coords, {
    latitude: PLACE.lat, longitude: PLACE.lng, accuracy: PLACE.accuracy,
    altitude: null, altitudeAccuracy: null, heading: null, speed: null,
  });
  for (let i = 0; i < 5; i++) assert.equal(await ask(page), PLACE.lat);
});

test('a request made by the first script on the page is mocked', async () => {
  const page = await t.ctx.newPage();
  await page.route('**/early', (r) => r.fulfill({ contentType: 'text/html', body:
    '<!doctype html><script>navigator.geolocation.getCurrentPosition(p => window.first = p.coords.latitude, e => window.first = "E" + e.code)</script>' }));
  await page.goto(t.url('a', '/early'));
  assert.equal(await until(() => page.evaluate(() => window.first), 'first position'), PLACE.lat);
});

test('switching on and off reaches pages that are already open, in several tabs', async () => {
  await t.set(OFF);
  const pages = [await t.open('a'), await t.open('b')];
  for (const p of pages) assert.equal(await ask(p), REAL.latitude);
  await t.set(ON);
  for (const p of pages) assert.equal(await ask(p), PLACE.lat);
  await t.set(OFF);
  for (const p of pages) assert.equal(await ask(p), REAL.latitude);
  await t.set(ON);
});

test('mocking survives reload and navigation', async () => {
  const page = await t.open('a');
  await page.reload();
  assert.equal(await ask(page), PLACE.lat);
  await page.goto(t.url('b'));
  assert.equal(await ask(page), PLACE.lat);
});

test('watchPosition follows switches and place changes, and repeats', async () => {
  await t.set(OFF);
  const page = await t.open();
  await watch(page);
  await until(async () => (await seen(page)).includes(REAL.latitude), 'real position while off');
  await t.set(ON);
  await until(async () => (await seen(page)).at(-1) === PLACE.lat, 'mocked position');
  await page.evaluate(() => { seen.length = 0; });
  await t.ctx.setGeolocation({ latitude: 12.5, longitude: 1 }); // the real device moves
  await until(async () => (await seen(page)).length >= 2, 'a repeat', 12000);
  assert.deepEqual([...new Set(await seen(page))], [PLACE.lat]);
  await t.set({ config: { ...ON.config, lat: -33.5 } });
  await until(async () => (await seen(page)).at(-1) === -33.5, 'the new place');
  await t.ctx.setGeolocation(REAL);
  await t.set(ON);
});

test('clearWatch stops a watch', async () => {
  const page = await t.open();
  await watch(page);
  await until(async () => (await seen(page)).length, 'first position');
  await page.evaluate(() => { navigator.geolocation.clearWatch(watchId); seen.length = 0; });
  await t.set({ config: { ...ON.config, lat: 5 } });
  await sleep(400);
  assert.deepEqual(await seen(page), []);
  await t.set(ON);
});

test('invalid arguments throw, as in the browser', async () => {
  const page = await t.open();
  const names = await page.evaluate(() => {
    const g = navigator.geolocation;
    const name = (fn) => { try { fn(); return 'no error'; } catch (e) { return e.constructor.name; } };
    return [name(() => g.getCurrentPosition()), name(() => g.watchPosition('x')), name(() => g.getCurrentPosition(() => {}, 5)),
      name(() => g.getCurrentPosition(() => {}, null, 5)), name(() => g.getCurrentPosition.call({}, () => {}))];
  });
  assert.deepEqual(names, Array(5).fill('TypeError'));
});
