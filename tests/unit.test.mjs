import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ext = fileURLToPath(new URL('../extension', import.meta.url));
const read = (name) => readFileSync(join(ext, name), 'utf8');
const sandbox = vm.createContext({ URL });
vm.runInContext(read('settings.js'), sandbox);
const { parseCoords, readBackup, resolve, ruleFor, siteKey, writeBackup } = sandbox.MockLoc;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('coordinates: accepted forms', () => {
  const cases = {
    '48.85837, 2.294481': [48.85837, 2.294481], '48.85837 2.294481': [48.85837, 2.294481],
    '-33.86,151.2': [-33.86, 151.2], '+10 , -20': [10, -20], '33.86 S, 151.2 E': [-33.86, 151.2],
    '40.7° N, 74° W': [40.7, -74], '90,180': [90, 180], '0,0': [0, 0],
  };
  for (const [text, [lat, lng]] of Object.entries(cases)) {
    const p = parseCoords(text);
    assert.deepEqual([p?.lat, p?.lng], [lat, lng], text);
  }
});
test('coordinates: out of range is an error, other text is not coordinates', () => {
  for (const text of ['91,0', '0,181', '-90.1 0']) assert.ok(parseCoords(text).error, text);
  for (const text of ['Paris', '10 Downing Street', '12345', '', '1,2,3']) assert.equal(parseCoords(text), null, text);
});
test('site keys', () => {
  assert.equal(siteKey('https://www.Example.com/a?b'), 'example.com');
  assert.equal(siteKey('maps.example.com:8080'), 'maps.example.com');
  for (const bad of ['', null, 'http://', 'a b']) assert.equal(siteKey(bad), '');
});
test('rules cover subdomains, the most specific wins, look-alikes do not match', () => {
  const sites = { 'example.com': { mode: 'real' }, 'maps.example.com': { mode: 'block' } };
  assert.equal(ruleFor(sites, 'www.example.com').mode, 'real');
  assert.equal(ruleFor(sites, 'x.maps.example.com').mode, 'block');
  assert.equal(ruleFor(sites, 'badexample.com'), null);
  assert.equal(ruleFor(sites, 'constructor'), null);
});
test('resolve: switch, default, rules', () => {
  const config = { enabled: true, lat: 1, lng: 2, accuracy: 3 };
  assert.deepEqual(plain(resolve({ config }, 'a.com')), { mode: 'mock', lat: 1, lng: 2, accuracy: 3 });
  assert.equal(resolve({}, 'a.com').mode, 'real');
  assert.equal(resolve({ config: { ...config, enabled: false }, sites: { 'a.com': { mode: 'block' } } }, 'a.com').mode, 'real');
  assert.equal(resolve({ config, defaultMode: 'real' }, 'a.com').mode, 'real');
  const own = { config, defaultMode: 'real', sites: { 'a.com': { mode: 'mock', lat: 5, lng: 6, accuracy: 7 } } };
  assert.deepEqual(plain(resolve(own, 'a.com')), { mode: 'mock', lat: 5, lng: 6, accuracy: 7 });
});
test('resolve: damaged settings never mean the real location', () => {
  for (const bad of [{ lat: 'x', lng: 1 }, { lat: 91, lng: 1 }, { lat: NaN, lng: 1 }, {}]) {
    assert.equal(resolve({ config: { enabled: true, ...bad } }, 'a.com').mode, 'block');
  }
  assert.equal(resolve({ config: { enabled: true, lat: 1, lng: 1 }, sites: { 'a.com': { mode: 'odd' } } }, 'a.com').mode, 'block');
  assert.equal(resolve({ config: { enabled: true, lat: 1, lng: 1, accuracy: 0 } }).accuracy, 20);
});

test('backup: comes back the same, and damaged or foreign files are handled', () => {
  const data = {
    saved: [{ name: 'Tower', lat: 1, lng: 2, accuracy: 3 }],
    sites: { 'a.com': { mode: 'mock', lat: 5, lng: 6, accuracy: 7, name: 'X' }, 'b.com': { mode: 'real' } },
  };
  assert.deepEqual(plain(readBackup(writeBackup(data))), { ...data, skipped: 0 });
  assert.ok(!writeBackup({ ...data, servers: { search: 'https://x/?key=secret' } }).includes('secret'));
  for (const bad of ['', 'x', 'null', '[]', '{}', '{"app":"other","version":1}']) assert.equal(readBackup(bad), null, bad);
  const odd = readBackup(JSON.stringify({ app: 'mock-location', version: 1,
    saved: [null, { name: 'No place' }, { lat: 1, lng: 2 }, { name: 'Far', lat: 91, lng: 0 }],
    sites: { 'a b': { mode: 'real' }, 'a.com': { mode: 'odd' }, 'b.com': { mode: 'mock' }, 'c.com': null, 'https://www.D.com/x': { mode: 'block', extra: 1 } } }));
  assert.deepEqual(plain(odd), { saved: [], sites: { 'd.com': { mode: 'block' } }, skipped: 8 });
});

test('manifest: valid, minimal, and every file exists', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.manifest_version, 3);
  assert.match(m.version, /^\d+(\.\d+){1,3}$/);
  assert.ok(m.description.length <= 132, 'store limit');
  assert.deepEqual(m.permissions, ['storage']);
  assert.equal(m.host_permissions, undefined);
  const files = [m.background.service_worker, m.action.default_popup, m.options_page,
    ...Object.values(m.icons), ...m.content_scripts.flatMap((c) => c.js)];
  for (const f of files) assert.ok(existsSync(join(ext, f)), f);
  assert.equal(m.content_scripts[0].world, 'MAIN', 'page.js must run before bridge.js');
  for (const c of m.content_scripts) {
    assert.ok(c.all_frames && c.match_origin_as_fallback);
    assert.equal(c.run_at, 'document_start');
  }
});
test('pages: every local file they load exists', () => {
  for (const page of ['popup.html', 'options.html', 'welcome.html']) {
    for (const [, f] of read(page).matchAll(/(?:src|href)="([\w./-]+)"/g)) assert.ok(existsSync(join(ext, f)), f);
  }
});
test('no remote code, logging, eval or tracking in our files', () => {
  for (const f of readdirSync(ext).filter((n) => /\.(js|html)$/.test(n))) {
    assert.doesNotMatch(read(f), /<script[^>]+https?:|\beval\(|new Function|console\.|sendBeacon/, f);
  }
});
