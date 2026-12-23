import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ask, OFF, ON, PLACE, REAL, seen, start, until, watch } from './helpers.mjs';

let t;
before(async () => { t = await start(); });
after(() => t?.stop());
const state = (page) => page.evaluate(async () => (await navigator.permissions.query({ name: 'geolocation' })).state);

test('granted: mocked while on, real while off', async () => {
  const page = await t.open();
  assert.deepEqual([await state(page), await ask(page)], ['granted', PLACE.lat]);
  await t.set(OFF);
  assert.deepEqual([await state(page), await ask(page)], ['granted', REAL.latitude]);
  await t.set(ON);
});

test('denied: stays denied, on or off', async () => {
  await t.permit('denied');
  const page = await t.open();
  assert.deepEqual([await state(page), await ask(page)], ['denied', 'E1']);
  await t.set(OFF);
  assert.deepEqual([await state(page), await ask(page)], ['denied', 'E1']);
  await t.set(ON);
  await t.permit('granted');
});

test('revoked while a page is watching: the watch ends with PERMISSION_DENIED', async () => {
  const page = await t.open();
  await watch(page);
  await until(async () => (await seen(page)).length, 'first position');
  await t.permit('denied');
  await until(async () => (await seen(page)).at(-1) === 'E1', 'the refusal', 9000);
  assert.equal(await ask(page), 'E1');
  assert.ok(!(await seen(page)).includes(REAL.latitude));
  await t.permit('granted');
});

// The prompt itself is simulated here (see fake-prompt.js).
test('not asked yet', async (ctx) => {
  const p = await start({ fakePrompt: true });
  const request = (page) => page.evaluate(() => {
    window.got = [];
    navigator.geolocation.getCurrentPosition((x) => got.push(x.coords.latitude), (e) => got.push(`E${e.code}`));
  });
  const got = (page) => page.evaluate(() => window.got);
  const answer = async (page, setting) => { await p.permit(setting); await page.evaluate(() => prompt.answer()); };
  try {
    for (const [setting, expected] of [['granted', PLACE.lat], ['denied', 'E1']]) {
      await ctx.test(`nothing is given until the person answers: ${setting}`, async () => {
        const page = await p.open();
        assert.equal(await state(page), 'prompt');
        await request(page);
        await until(() => page.evaluate(() => prompt.asked() === 1), 'the prompt');
        await page.waitForTimeout(300);
        assert.deepEqual(await got(page), []);
        await answer(page, setting);
        await until(async () => (await got(page)).length, 'the answer');
        assert.deepEqual(await got(page), [expected]);
      });
    }
    await ctx.test('mocking turned on while the browser is still working on a real request', async () => {
      await p.set(OFF);
      const page = await p.open();
      await request(page);
      await watch(page);
      assert.equal(await page.evaluate(() => prompt.asked()), 2, 'both requests reached the browser');
      await p.set(ON);
      await answer(page, 'granted');
      await until(async () => (await got(page)).length && (await seen(page)).length, 'the answers');
      assert.deepEqual([...await got(page), ...new Set(await seen(page))], [PLACE.lat, PLACE.lat]);
    });
  } finally { await p.stop(); }
});
