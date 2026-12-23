import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ask, OFF, ON, PLACE, REAL, start, until } from './helpers.mjs';

let t;
let reply = null; // how the stubbed search answers
let requests = [];
before(async () => {
  t = await start();
  await t.ctx.route(/nominatim\.openstreetmap\.org/, (route) => { requests.push(route.request().url()); return reply(route); });
});
after(() => t?.stop());
const LISBON = [{ display_name: 'Lisbon, Portugal', lat: '38.7077507', lon: '-9.1365919' }];
const text = (popup, id) => popup.locator(id).textContent();
const search = async (popup, q) => { await popup.fill('#query', q); await popup.click('#go'); };

test('the tab status says what the page really gets', async () => {
  const page = await t.open('a');
  const says = async (pattern) => {
    const popup = await t.popup(page);
    assert.match(await text(popup, '#tab-text'), pattern);
    await popup.close();
  };
  await says(/^Active\. a\.localhost gets the chosen place/);
  await t.permit('denied');
  await says(/blocked in your browser/);
  await t.permit('prompt');
  await says(/asks you before/);
  await t.permit('granted');
  await t.set({ sites: { 'a.localhost': { mode: 'real' } } });
  await says(/your real location/);
  await t.set({ sites: {}, ...OFF });
  await says(/^Off\./);
  await t.set(ON);
  const blank = await t.ctx.newPage();
  await blank.goto('chrome://version');
  await says(/^Active/);
  const popup = await t.popup(blank);
  assert.match(await text(popup, '#tab-text'), /^Not active in this tab/);
  assert.ok(await popup.isVisible('#reload'));
  for (const p of [popup, blank, page]) await p.close();
});

test('search: a result sets the place, is remembered, and is not requested twice', async () => {
  requests = [];
  reply = (route) => route.fulfill({ json: LISBON });
  await t.set(OFF);
  const page = await t.open('a');
  const popup = await t.popup(page);
  await search(popup, 'Lisbon');
  await popup.click('#results button');
  await until(async () => (await t.get('config')).config.name === 'Lisbon, Portugal', 'the place');
  assert.equal((await t.get('config')).config.enabled, true);
  assert.equal(await ask(page), 38.707751);
  await search(popup, 'lisbon');
  await popup.waitForSelector('#results button');
  assert.equal(requests.length, 1);
  assert.equal((await t.get('recent')).recent[0].name, 'Lisbon, Portugal');
  await popup.close();
});

test('search: failures are explained and change nothing', async () => {
  const popup = await t.popup();
  const before = (await t.get('config')).config;
  const cases = [
    [(r) => r.fulfill({ json: [] }), /No places found/],
    [(r) => r.fulfill({ status: 429, body: '' }), /refused/],
    [(r) => r.fulfill({ status: 500, body: '' }), /Search failed/],
    [(r) => r.fulfill({ body: 'not json' }), /Search failed/],
    [(r) => r.abort(), /Search failed/],
  ];
  for (const [i, [answer, message]] of cases.entries()) {
    reply = answer;
    await search(popup, `nowhere ${i}`);
    await until(async () => message.test(await text(popup, '#message')), String(message));
  }
  assert.deepEqual((await t.get('config')).config, before);
  await popup.close();
});

test('coordinates: valid ones are used, invalid ones are refused', async () => {
  const popup = await t.popup();
  await search(popup, '33.86 S, 151.2 E');
  await until(async () => (await t.get('config')).config.lat === -33.86, 'the place');
  await search(popup, '95, 10');
  assert.match(await text(popup, '#message'), /out of range/);
  for (const [field, value] of [['#lat', '91'], ['#lng', '-181'], ['#accuracy', '0'], ['#lat', '']]) {
    const was = await popup.inputValue(field);
    await popup.fill(field, value);
    await popup.click('#coords button');
    await popup.fill(field, was);
  }
  assert.equal((await t.get('config')).config.lat, -33.86);
  await popup.fill('#accuracy', '500');
  await popup.click('#coords button');
  await until(async () => (await t.get('config')).config.accuracy === 500, 'the accuracy');
  await popup.close();
});

test('saving does not overwrite a field being typed in', async () => {
  const popup = await t.popup();
  await search(popup, '1, 2');
  await until(async () => (await t.get('config')).config.lat === 1, 'the place');
  await popup.fill('#accuracy', '777');
  await popup.waitForTimeout(300);
  assert.equal(await popup.inputValue('#accuracy'), '777');
  await popup.close();
});

test('map click and marker drag choose a place', async () => {
  await t.set(ON);
  const popup = await t.popup();
  await popup.locator('#map').click({ position: { x: 300, y: 60 } });
  const clicked = await until(async () => { const { config } = await t.get('config'); return config.lat !== PLACE.lat && config; }, 'the click');
  await popup.waitForTimeout(200);
  const pin = await popup.locator('.pin').boundingBox();
  await popup.mouse.move(pin.x + 12, pin.y + 20);
  await popup.mouse.down();
  await popup.mouse.move(pin.x - 60, pin.y + 60, { steps: 8 });
  await popup.mouse.up();
  await until(async () => (await t.get('config')).config.lat !== clicked.lat, 'the drag');
  await popup.close();
});

test('save a place, switch to it, and give this site its own rule', async () => {
  await t.set({ ...ON, saved: [], recent: [], sites: {} });
  const page = await t.open('a');
  const popup = await t.popup(page);
  await popup.click('#save');
  await popup.fill('#name', 'Tower');
  await popup.click('#name-form button');
  await until(async () => (await t.get('saved')).saved?.length === 1, 'the saved place');
  await search(popup, '10, 20');
  await until(async () => await ask(page) === 10, 'the other place');
  await popup.selectOption('#places', { label: 'Tower' });
  await until(async () => await ask(page) === PLACE.lat, 'the saved place in use');
  await popup.selectOption('#site-mode', 'real');
  await until(async () => await ask(page) === REAL.latitude, 'the site rule');
  await until(async () => /real location/.test(await text(popup, '#tab-text')), 'the status');
  await popup.selectOption('#site-mode', '');
  await until(async () => await ask(page) === PLACE.lat, 'the rule removed');
  await popup.close();
});

test('coordinates: an error names the field, and a pasted pair fills both', async () => {
  const popup = await t.popup();
  await popup.fill('#lng', '200');
  assert.match(await popup.getAttribute('#set', 'class'), /primary/);
  await popup.press('#lng', 'Enter');
  assert.match(await text(popup, '#coords-error'), /^Longitude must be/);
  assert.equal(await popup.evaluate(() => document.activeElement.id), 'lng');
  await popup.evaluate(() => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', '-33.86, 151.2');
    document.querySelector('#lat').dispatchEvent(new ClipboardEvent('paste', { clipboardData, cancelable: true }));
  });
  assert.deepEqual([await popup.inputValue('#lat'), await popup.inputValue('#lng')], ['-33.86', '151.2']);
  assert.equal(await text(popup, '#coords-error'), '');
  await popup.press('#lng', 'Enter');
  await until(async () => (await t.get('config')).config.lng === 151.2, 'the place');
  await popup.close();
});

test('keyboard: search, move to a result, choose it, and turn mocking off', async () => {
  await t.set({ ...ON, searches: [] });
  reply = (route) => route.fulfill({ json: [...LISBON, { display_name: 'Lisbon, Ohio, United States', lat: '40.77', lon: '-80.76' }] });
  const popup = await t.popup();
  assert.equal(await popup.evaluate(() => document.activeElement.id), 'query');
  await popup.keyboard.type('Lisbon');
  await popup.keyboard.press('Enter');
  await popup.waitForSelector('#results button');
  await popup.keyboard.press('Escape');
  assert.equal(await popup.locator('#results button').count(), 0);
  await popup.keyboard.press('Enter');
  await popup.waitForSelector('#results button');
  await popup.keyboard.press('ArrowDown');
  await popup.keyboard.press('ArrowDown');
  await popup.keyboard.press('Enter');
  await until(async () => (await t.get('config')).config.lat === 40.77, 'the second result');
  await until(async () => await text(popup, '#place') === 'Lisbon', 'the name');
  assert.equal(await text(popup, '#region'), 'Ohio, United States');
  await popup.focus('#enabled');
  await popup.keyboard.press('Space');
  await until(async () => (await t.get('config')).config.enabled === false, 'mocking off');
  assert.equal(await text(popup, '#state'), 'Off');
  await popup.close();
});

test('a saved place is marked, and can be removed', async () => {
  await t.set({ ...ON, saved: [{ ...PLACE, name: 'Tower' }, { lat: 1, lng: 2, accuracy: 3, name: 'Other' }] });
  const popup = await t.popup();
  assert.equal(await popup.getAttribute('#save', 'aria-pressed'), 'true');
  await popup.click('#save');
  await popup.click('#cancel-name');
  assert.equal((await t.get('saved')).saved.length, 2);
  await popup.click('#save');
  await popup.click('#remove');
  await until(async () => (await t.get('saved')).saved.length === 1, 'the removal');
  assert.equal((await t.get('saved')).saved[0].name, 'Other');
  assert.equal(await popup.getAttribute('#save', 'aria-pressed'), 'false');
  await popup.close();
});

test('the popup fits the browser’s limit, even with every message showing', async () => {
  const page = await t.open('a');
  await t.set({ ...ON, sites: { 'a.localhost': { mode: 'mock', lat: 1, lng: 2, accuracy: 3, name: 'A very long place name, '.repeat(8) } } });
  const popup = await t.popup(page);
  await popup.fill('#lat', '');
  await popup.press('#lat', 'Enter');
  await popup.evaluate(() => { document.querySelector('#tab-text').textContent = 'long status '.repeat(20); });
  const size = await popup.evaluate(() => ({
    height: document.body.getBoundingClientRect().height, inner: document.body.scrollHeight,
    width: document.documentElement.scrollWidth, map: document.querySelector('#map').clientHeight,
  }));
  assert.ok(size.height <= 600 && size.inner <= 600 && size.width <= 380 && size.map >= 130, JSON.stringify(size));
  await popup.setViewportSize({ width: 380, height: 510 }); // what a short browser window leaves
  await popup.reload();
  await until(() => popup.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'the map to give way');
  assert.ok(await popup.evaluate(() => document.querySelector('#map').clientHeight) >= 130);
  await t.set({ sites: {} });
  await popup.close();
  await page.close();
});

test('the bigger map: keeps its centre, is remembered, and can be used and closed', async () => {
  await t.set(ON);
  const popup = await t.popup();
  await popup.setViewportSize({ width: 800, height: 600 });
  const look = () => popup.evaluate(() => {
    const offCentre = () => { // how far the pin's point is from the middle of the map
      const [pin, box] = ['.pin', '#map'].map((s) => document.querySelector(s).getBoundingClientRect());
      return Math.hypot(pin.x + pin.width / 2 - box.x - box.width / 2, pin.bottom - box.y - box.height / 2);
    };
    const { width, height } = document.body.getBoundingClientRect();
    const el = document.querySelector('#map');
    return { width, height, map: [el.clientWidth, el.clientHeight], off: offCentre(), coords: document.querySelector('#coords').checkVisibility() };
  });
  const small = await look();
  await popup.click('#resize');
  await popup.waitForTimeout(400);
  let big = await look();
  assert.ok(big.width <= 800 && big.height <= 600 && big.map[0] >= 740 && big.map[1] >= 400 && !big.coords, JSON.stringify(big));
  assert.ok(big.off < 4 && small.off < 4, `${big.off} ${small.off}`);
  await popup.reload();
  await popup.waitForTimeout(400);
  big = await look();
  assert.ok(big.map[0] >= 740, 'remembered');
  await popup.locator('#map').click({ position: { x: 600, y: 300 } });
  await until(async () => (await t.get('config')).config.lat !== PLACE.lat, 'the click');
  await popup.click('#resize');
  assert.deepEqual([(await look()).width, (await look()).coords], [small.width, true]);
  await popup.close();
});

test('the popup works when the map can’t load, and with another map service', async () => {
  await t.set(ON);
  const down = (route) => route.abort();
  await t.ctx.route(/openfreemap/, down);
  let popup = await t.popup();
  await until(async () => /map didn’t load/.test(await text(popup, '#message')), 'the message');
  await search(popup, '3, 4');
  await until(async () => (await t.get('config')).config.lat === 3, 'the place');
  await popup.close();
  await t.ctx.unroute(/openfreemap/, down);
  const asked = [];
  await t.ctx.route(/tiles\.example/, (route) => { asked.push(route.request().url()); return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: '' }); });
  await t.set({ servers: { tiles: 'https://{s}.tiles.example/{z}/{x}/{y}{r}.png' } });
  popup = await t.popup();
  await until(() => asked.length, 'a request to the other service');
  assert.match(asked[0], /^https:\/\/[abc]\.tiles\.example\/\d+\/\d+\/\d+\.png$/);
  await popup.close();
  await t.admin.evaluate(() => chrome.storage.local.remove('servers'));
});

test('settings page: rules, default, services, clearing', async () => {
  await t.set({ ...ON, sites: {}, recent: [PLACE], searches: [{ q: 'x', results: [] }] });
  const o = t.admin;
  await o.bringToFront();
  await o.fill('#site', 'https://www.example.com/path');
  await o.selectOption('#site-mode', 'block');
  await o.click('#add-site button');
  await until(async () => (await t.get('sites')).sites['example.com']?.mode === 'block', 'the rule');
  await o.click('#sites button');
  await until(async () => !(await t.get('sites')).sites['example.com'], 'the rule removed');
  await o.selectOption('#default-mode', 'real');
  await until(async () => (await t.get('defaultMode')).defaultMode === 'real', 'the default');
  await o.selectOption('#default-mode', 'mock');
  await o.fill('#search', 'http://insecure.example/search');
  await o.click('#servers button');
  assert.match(await text(o, '#message'), /https/);
  await o.fill('#search', 'https://geo.example/search');
  await o.click('#servers button');
  await until(async () => (await t.get('servers')).servers?.search === 'https://geo.example/search', 'the service');
  await o.click('#clear');
  await until(async () => !('recent' in await t.get(['recent', 'searches'])), 'the history cleared');
});

test('a site with its own place: the popup shows it, and choosing changes only what is selected', async () => {
  await t.set({ ...ON, saved: [], sites: {} });
  const [a, b] = [await t.open('a'), await t.open('b')];
  let popup = await t.popup(a);
  assert.ok(!await popup.isVisible('#scope'));
  await popup.selectOption('#site-mode', 'mock');
  await popup.waitForSelector('#scope');
  await search(popup, '10, 20');
  await until(async () => await ask(a) === 10, 'the site to move');
  assert.equal(await ask(b), PLACE.lat, 'other sites stay');
  await until(async () => /set for a\.localhost\. Reload/.test(await text(popup, '#message')), 'the message');
  await popup.close();

  popup = await t.popup(a); // opened again, it starts with the site's own place
  assert.equal(await popup.inputValue('#lat'), '10');
  await popup.click('#save');
  await popup.fill('#name', 'Mine');
  await popup.click('#save-name');
  await until(async () => (await t.get('sites')).sites['a.localhost'].name === 'Mine', 'the name');
  await popup.locator('#scope [value=others]').click();
  assert.equal(await popup.inputValue('#lat'), String(PLACE.lat));
  await popup.locator('#map').click({ position: { x: 300, y: 60 } }); // the map moved too
  const { lat } = await until(async () => { const { config } = await t.get('config'); return config.lat !== PLACE.lat && config; }, 'the click');
  assert.ok(Math.abs(lat - PLACE.lat) < 0.2, `${lat}`);
  assert.match(await text(popup, '#message'), /set for other sites/);
  assert.deepEqual([await ask(a), await ask(b)], [10, lat]);
  await popup.selectOption('#site-mode', '');
  await until(async () => await ask(a) === lat, 'the rule removed');
  assert.ok(!await popup.isVisible('#scope'));
  await popup.selectOption('#site-mode', 'real');
  await until(async () => (await t.get('sites')).sites['a.localhost']?.mode === 'real', 'the real rule');
  await search(popup, '3, 4');
  await until(async () => /still gets your real location/.test(await text(popup, '#message')), 'the warning');
  await t.set({ sites: {} });
  for (const p of [popup, a, b]) await p.close();
});

test('export and import: adds, replaces the same names, and refuses other files', async () => {
  const o = t.admin;
  const tower = { name: 'Tower', lat: 1, lng: 2, accuracy: 3 };
  await t.set({ saved: [tower], sites: { 'a.com': { mode: 'real' } } });
  await o.bringToFront();
  const [download] = await Promise.all([o.waitForEvent('download'), o.click('#export')]);
  const file = await download.path();
  await t.set({ saved: [{ ...tower, lat: 9 }, { ...tower, name: 'Kept' }], sites: { 'b.com': { mode: 'block' } } });
  await o.setInputFiles('#file', file);
  await until(async () => /Imported 1 place and 1 site rule\. 1 rule let/.test(await text(o, '#message')), 'the import');
  const { saved, sites } = await t.get(['saved', 'sites']);
  assert.deepEqual(saved.map((p) => [p.name, p.lat]), [['Kept', 1], ['Tower', 1]]);
  assert.deepEqual(sites, { 'a.com': { mode: 'real' }, 'b.com': { mode: 'block' } });
  await o.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await until(async () => /Nothing was changed/.test(await text(o, '#message')), 'the refusal');
  assert.equal((await t.get('saved')).saved.length, 2);
  await t.set({ saved: [], sites: {} });
});

test('welcome page: steps are ticked when done', async () => {
  await t.set(OFF);
  const page = await t.ctx.newPage();
  await page.goto(`chrome-extension://${t.id}/welcome.html`);
  assert.equal(await page.locator('#choose.done').count(), 0);
  await t.set(ON);
  await page.waitForSelector('#choose.done');
  await page.close();
});
