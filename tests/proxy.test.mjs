import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../search-proxy/worker.js';

test('search proxy: hides the key, answers like Nominatim, and passes on refusals', async (t) => {
  let asked;
  let answer;
  t.mock.method(globalThis, 'fetch', async (url) => { asked = new URL(url); return answer(); });
  const env = { LOCATIONIQ_KEY: 'secret', LIMIT: { limit: async () => ({ success: true }) } };
  const get = (path, init, e = env) => worker.fetch(new Request(`https://proxy.example${path}`, init), e);

  answer = () => Response.json(Array.from({ length: 7 }, () => ({ display_name: 'Lisbon', lat: '1', lon: '2', licence: 'x' })));
  const ok = await get('/search?format=jsonv2&limit=5&q=Lisbon%20%26key%3Dx');
  assert.equal(ok.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual((await ok.json())[0], { display_name: 'Lisbon', lat: '1', lon: '2' });
  assert.deepEqual([asked.searchParams.get('q'), asked.searchParams.getAll('key')], ['Lisbon &key=x', ['secret']]);

  answer = () => new Response('{"error":"Unable to geocode"}', { status: 404 });
  assert.deepEqual(await (await get('/search?q=nowhere')).json(), []);
  for (const [from, to] of [[429, 429], [401, 502], [500, 502]]) {
    answer = () => new Response('secret', { status: from });
    const res = await get('/search?q=x');
    assert.equal(res.status, to);
    assert.doesNotMatch(await res.text(), /secret/);
  }
  answer = () => { throw new Error('down'); };
  assert.equal((await get('/search?q=x')).status, 502);

  asked = null;
  assert.equal((await get('/search?q=')).status, 400);
  assert.equal((await get(`/search?q=${'x'.repeat(201)}`)).status, 400);
  assert.equal((await get('/other?q=x')).status, 404);
  assert.equal((await get('/search?q=x', { method: 'POST' })).status, 405);
  assert.equal((await get('/search?q=x', {}, { ...env, LIMIT: { limit: async () => ({ success: false }) } })).status, 429);
  assert.equal(asked, null, 'refused requests must not reach LocationIQ');
});
