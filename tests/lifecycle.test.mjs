import test from 'node:test';
import assert from 'node:assert/strict';
import { ask, OFF, PLACE, start, until } from './helpers.mjs';

test('works while the service worker is stopped, and the badge follows when it wakes', async () => {
  const t = await start();
  try {
    const session = await t.ctx.newCDPSession(t.admin);
    const workers = async () => (await session.send('Target.getTargets')).targetInfos
      .filter((x) => x.type === 'service_worker' && x.url.includes(t.id));
    const stop = async () => {
      for (const w of await workers()) await session.send('Target.closeTarget', { targetId: w.targetId });
      await until(async () => (await workers()).length === 0, 'the worker to stop');
    };
    await stop();
    const page = await t.open('a');
    assert.equal(await ask(page), PLACE.lat);
    assert.equal((await workers()).length, 0, 'an ordinary page should not wake the worker');
    await t.set(OFF);
    await until(() => t.admin.evaluate(async () => await chrome.action.getBadgeText({}) === ''), 'badge cleared');
  } finally { await t.stop(); }
});

test('settings and badge survive a browser restart', async () => {
  const first = await start();
  await first.set({ saved: [{ name: 'Home', lat: 1, lng: 2, accuracy: 3 }], sites: { 'b.localhost': { mode: 'block' } } });
  await first.stop({ keep: true });
  const t = await start({ profile: first.dir, setup: null });
  try {
    const stored = await t.get(['config', 'saved', 'sites']);
    assert.equal(stored.config.enabled, true);
    assert.equal(stored.saved[0].name, 'Home');
    assert.equal(await ask(await t.open('a')), PLACE.lat);
    assert.equal(await ask(await t.open('b')), 'E1');
    await until(() => t.admin.evaluate(async () => await chrome.action.getBadgeText({}) === 'ON'), 'the ON badge');
  } finally { await t.stop(); }
});
