import test from 'node:test';
import assert from 'node:assert/strict';
import { OFF, PLACE, REAL, start } from './helpers.mjs';

test('verification page: agrees with the extension, on, off and blocked', async () => {
  const t = await start();
  const check = async () => {
    const page = await t.open('a', '/verify');
    await page.click('#run');
    await page.waitForFunction(() => !document.querySelector('#run').disabled);
    const cell = (id) => page.locator(`#${id}`).textContent();
    return { verdict: await cell('verdict'), page, cell };
  };
  try {
    const on = await check();
    const place = `${PLACE.lat}, ${PLACE.lng}`;
    assert.equal(on.verdict, `This site gets ${place} everywhere it asked.`);
    for (const id of ['current', 'watched', 'frame-new', 'frame-srcdoc', 'frame-same', 'frame-sandbox']) assert.equal(await on.cell(id), place, id);
    assert.equal(await on.cell('accuracy'), '25 m');
    assert.equal(await on.cell('permission'), 'allowed');
    assert.equal(await on.cell('replaced'), 'yes');
    assert.ok(await on.cell('timezone'));
    await t.set({ sites: { 'a.localhost': { mode: 'block' } } });
    assert.equal((await check()).verdict, 'This site gets no location.');
    // Chromium's emulated device leaves a second real request unanswered, even without
    // the extension, so watchPosition may time out here. The other rows must agree.
    await t.set({ ...OFF, sites: {} });
    assert.equal((await check()).verdict, `This site gets ${REAL.latitude}, ${REAL.longitude} everywhere it asked.`);
  } finally { await t.stop(); }
});
