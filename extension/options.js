const $ = (id) => document.getElementById(id);
const { DEFAULT_PLACE, SERVERS, siteKey, validPlace, writeBackup, readBackup, label } = MockLoc;
const store = chrome.storage.local;
const say = (text) => { $('message').textContent = text; };

const WHAT = { real: 'Real location, if you allow it', block: 'No location' };
const row = (text, remove) => {
  const li = document.createElement('li');
  const span = document.createElement('span');
  span.textContent = text;
  const button = document.createElement('button');
  button.className = 'plain';
  button.textContent = 'Remove';
  button.setAttribute('aria-label', `Remove ${text}`);
  button.onclick = remove;
  li.append(span, button);
  return li;
};
const empty = (text) => { const li = document.createElement('li'); li.textContent = text; return li; };

const render = async () => {
  const { sites = {}, saved = [], defaultMode = 'mock', servers = {} } = await store.get(['sites', 'saved', 'defaultMode', 'servers']);
  $('default-mode').value = defaultMode;
  const rules = Object.entries(sites).sort(([a], [b]) => a.localeCompare(b));
  $('sites').replaceChildren(...rules.map(([key, rule]) => row(
    `${key}: ${WHAT[rule.mode] || label(rule)}`,
    async () => { const { [key]: gone, ...rest } = (await store.get('sites')).sites; await store.set({ sites: rest }); },
  )), ...(rules.length ? [] : [empty('No site rules yet.')]));
  $('saved').replaceChildren(...saved.map((p) => row(
    `${p.name}: ${p.lat}, ${p.lng}`,
    async () => { await store.set({ saved: (await store.get('saved')).saved.filter((s) => s.name !== p.name) }); },
  )), ...(saved.length ? [] : [empty('No saved places yet.')]));
  for (const name of ['tiles', 'search']) {
    $(name).placeholder = name === 'tiles' ? 'OpenFreeMap' : SERVERS[name];
    if (document.activeElement !== $(name)) $(name).value = servers[name] || '';
  }
};

$('default-mode').onchange = (e) => store.set({ defaultMode: e.target.value });
$('add-site').onsubmit = async (e) => {
  e.preventDefault();
  const key = siteKey($('site').value);
  if (!key) { say('Enter a site such as example.com.'); return; }
  const { config, sites = {} } = await store.get(['config', 'sites']);
  const { lat, lng, accuracy, name } = validPlace(config) ? config : DEFAULT_PLACE;
  const mode = $('site-mode').value;
  await store.set({ sites: { ...sites, [key]: mode === 'mock' ? { mode, lat, lng, accuracy, name } : { mode } } });
  $('site').value = '';
  say(`Added a rule for ${key}.`);
};
$('export').onclick = async () => {
  const url = URL.createObjectURL(new Blob([writeBackup(await store.get(['saved', 'sites']))], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'mock-location-places.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const count = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const [file] = $('file').files;
  if (!file) return;
  try {
    const got = readBackup(await file.text());
    if (!got) { say('That isn’t a file exported from Mock Location. Nothing was changed.'); return; }
    const { saved = [], sites = {} } = await store.get(['saved', 'sites']);
    const names = new Set(got.saved.map((p) => p.name));
    await store.set({ saved: [...saved.filter((p) => !names.has(p.name)), ...got.saved], sites: { ...sites, ...got.sites } });
    const real = Object.values(got.sites).filter((r) => r.mode === 'real').length;
    say([`Imported ${count(got.saved.length, 'place')} and ${count(Object.keys(got.sites).length, 'site rule')}.`,
      real && `${count(real, 'rule')} let a site have your real location.`,
      got.skipped && `Skipped ${count(got.skipped, 'damaged entry').replace('entrys', 'entries')}.`].filter(Boolean).join(' '));
  } catch {
    say('Couldn’t import that file. Nothing was changed.');
  } finally { $('file').value = ''; } // so the same file can be chosen again
};
$('clear').onclick = async () => {
  await store.remove(['recent', 'searches']);
  say('Cleared recent places and searches.');
};
$('servers').onsubmit = async (e) => {
  e.preventDefault();
  const servers = {};
  for (const name of ['tiles', 'search']) {
    const value = $(name).value.trim();
    if (!value) continue;
    if (!value.startsWith('https://')) { say('Service addresses must start with https://.'); return; }
    if (name === 'tiles' && !['{z}', '{x}', '{y}'].every((part) => value.includes(part))) {
      say('The map address must contain {z}, {x} and {y}.');
      return;
    }
    servers[name] = value;
  }
  await store.set({ servers });
  say('Saved the services.');
};
chrome.storage.onChanged.addListener(render);
render();
