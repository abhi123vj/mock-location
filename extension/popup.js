const $ = (id) => document.getElementById(id);
const { DEFAULT_PLACE, SERVERS, VERIFY_URL, resolve, validPlace, validAccuracy, siteKey, ruleFor, parseCoords, label } = MockLoc;
const store = chrome.storage.local;
const RECENT_MAX = 8;
const SEARCHES_MAX = 10;
const SEARCH_GAP_MS = 1000; // the search service allows one request a second

let config = { enabled: false, ...DEFAULT_PLACE };
let sites = {};
let saved = [];
let recent = [];
let searches = [];
let servers = SERVERS;
let defaultMode = 'mock';
let tab = null; // the active tab
let page = null; // what its content script reports, or null when it isn't running there

// A site with its own place has two that matter: its own, and the one for other sites.
// Everything in the popup shows and changes one of them.
let scope = 'site';
const ownRule = () => { const rule = ruleFor(sites, page?.host); return rule?.mode === 'mock' ? rule : null; };
const target = () => (scope === 'site' ? ownRule() : null);
const shown = () => {
  const rule = target();
  if (!rule) return config;
  // Like a damaged main place: it can't be drawn, and the site gets nothing until another is chosen.
  if (!validPlace(rule)) return DEFAULT_PLACE;
  return { name: '', ...rule, accuracy: validAccuracy(rule.accuracy) ? rule.accuracy : DEFAULT_PLACE.accuracy };
};
// Changes the shown place, and returns what to store.
const change = (values) => {
  const rule = target();
  if (!rule) { config = { ...config, ...values }; return { config }; }
  sites = { ...sites, [rule.key]: { ...sites[rule.key], ...values } };
  return { sites };
};
// Runs something that can change which place is shown, and moves the map if it did.
const reshow = (act) => {
  const { lat, lng } = shown();
  act();
  const now = shown();
  if (now.lat !== lat || now.lng !== lng) map?.view(now);
};

// kind: '' (stays), 'error' (stays), or 'ok' (goes away by itself)
let said = 0;
const say = (text, kind = '') => {
  const mine = ++said;
  $('message').textContent = text;
  $('message').className = kind;
  if (kind === 'ok') setTimeout(() => { if (mine === said) say(''); }, 3000);
};
const closeResults = () => {
  if (!$('results').firstChild) return;
  $('results').replaceChildren();
  say('');
};

let map = null; // see map.js; null until it has loaded, and stays null if it can't

// The map changes size with its button, and when a message needs room. Its centre stays put.
// In a short window the browser gives the popup less than 600px. Shrink the map rather than scroll.
const fit = () => {
  if (innerHeight >= 400 && innerHeight < document.documentElement.scrollHeight) document.body.style.maxHeight = `${innerHeight}px`;
};
// The bigger map is remembered. It is only about this window, so it isn't kept with the settings.
const resize = (big) => {
  document.body.classList.toggle('big', big);
  $('resize-icon').setAttribute('href', big ? '#i-shrink' : '#i-expand');
  $('resize').title = big ? 'Smaller map' : 'Bigger map';
  $('resize').setAttribute('aria-label', $('resize').title);
  localStorage.setItem('bigMap', big ? '1' : '');
  setTimeout(fit, 250); // once the popup has reached its full size
};
$('resize').onclick = () => resize(!document.body.classList.contains('big'));
resize(!!localStorage.getItem('bigMap'));

// What the current tab really gets. This never says "mocked" without the page confirming it.
const tabStatus = () => {
  if (!config.enabled) return ['Off.', 'Sites get your real location if you allow it.', 'off'];
  if (!page) return ['Not active in this tab.', 'Reload it if it was already open. Browser and Google sign-in pages can’t be covered.', 'warn'];
  const name = page.host || 'This page';
  if (!page.secure) return ['No location.', `${name} isn’t secure (HTTP), so the browser gives it none.`, 'warn'];
  if (page.mode === 'real') return ['Real location.', `${name} gets your real location if you allow it.`, 'warn'];
  if (page.mode === 'block') return ['No location.', `${name} gets nothing, as if you had blocked it.`, 'on'];
  if (page.permission === 'denied') return ['No location.', `${name} is blocked in your browser’s site settings.`, 'warn'];
  if (page.permission === 'prompt') return ['Active.', `The browser asks you before ${name} gets this place.`, 'on'];
  return ['Active.', `${name} gets ${ruleFor(sites, page.host) ? 'its own' : 'the chosen'} place.`, 'on'];
};
const askPage = async () => {
  page = tab ? await chrome.tabs.sendMessage(tab.id, { type: 'status' }, { frameId: 0 }).catch(() => null) : null;
};

// 'Lisbon, Portugal' -> ['Lisbon', 'Portugal']. Long addresses keep only their last parts, without postcodes.
const describe = (p) => {
  const at = `${p.lat}, ${p.lng}`;
  if (!p.name) return ['Point on the map', at];
  const [title, ...rest] = p.name.split(',').map((part) => part.trim()).filter(Boolean);
  const region = rest.filter((part) => !/^[\d\s-]+$/.test(part)).slice(-2).join(', ');
  return [title || p.name, region || at];
};
const savedHere = () => {
  const here = saved.filter((s) => s.lat === shown().lat && s.lng === shown().lng);
  return here.find((s) => s.name === shown().name) || here[0];
};

const options = (group, places) => {
  const el = document.createElement('optgroup');
  el.label = group;
  places.forEach((p, i) => el.append(new Option(label(p), `${group}:${i}`)));
  return places.length ? [el] : [];
};
const render = () => {
  const here = shown();
  $('enabled').checked = config.enabled;
  $('state').textContent = config.enabled ? 'On' : 'Off';
  document.body.classList.toggle('active', config.enabled);
  $('lat').value = here.lat;
  $('lng').value = here.lng;
  $('accuracy').value = here.accuracy;
  showFieldState();
  const [title, region] = describe(here);
  $('place').textContent = title;
  $('region').textContent = region;
  $('chosen').firstElementChild.title = label(here);
  map?.set(here);
  const star = savedHere() ? 'Saved. Remove it, or save it under another name' : 'Save this place';
  $('save').title = star;
  $('save').setAttribute('aria-label', star);
  $('save').setAttribute('aria-pressed', !!savedHere());

  $('places').replaceChildren(new Option('Saved', ''), ...options('Saved', saved), ...options('Recent', recent));
  $('places').disabled = !saved.length && !recent.length;
  $('places').title = $('places').disabled ? 'No saved or recent places yet' : 'Saved and recent places';
  $('searched').replaceChildren(...searches.map((s) => new Option(s.q)));
  renderTab();
};
const GETS = { mock: 'the chosen place', real: 'your real location', block: 'no location' };
// Separate, because it is also redrawn a moment later, when someone may be typing.
const renderTab = () => {
  const [title, detail, kind] = tabStatus();
  const strong = document.createElement('strong');
  strong.textContent = title;
  $('tab-text').replaceChildren(strong, ` ${detail}`);
  $('tab').className = kind;
  $('tab-icon').setAttribute('href', `#i-${kind}`);
  $('reload').hidden = !config.enabled || !!page || !tab;

  const own = ownRule();
  $('scope').hidden = !own;
  if (own) {
    $('scope-site').textContent = $('scope-site').title = own.key;
    document.querySelector(`#scope [value=${scope}]`).checked = true;
  }

  const key = siteKey(page?.host);
  $('site-area').hidden = !key;
  if (key) {
    const rule = ruleFor(sites, key);
    $('site').textContent = $('site').title = rule?.key || key;
    $('site-rule').textContent = !config.enabled ? 'Paused while off'
      : !rule ? `Gets ${GETS[defaultMode] || GETS.block}`
        : rule.mode === 'mock' ? `Always gets ${describe(rule)[0]}` : `Always gets ${GETS[rule.mode] || GETS.block}`;
    $('site-rule').title = rule?.mode === 'mock' ? label(rule) : '';
    $('site-mode').value = rule?.mode || '';
    $('site-mode').disabled = !config.enabled;
  }
};
// Saves, then shows what the page reports once it has had the change.
const write = async (changes, done = '') => {
  const before = said;
  try {
    await store.set(changes);
    if (done && before === said) say(done, 'ok');
  } catch {
    say('Couldn’t save that. Nothing was changed.', 'error');
    await read();
  }
  render();
  await new Promise((r) => setTimeout(r, 80));
  await askPage();
  renderTab();
};

// Who gets the place just chosen. The current site may not be among them.
const placed = (wasOff) => {
  const rule = target();
  const set = rule ? `Location set for ${rule.key}.` : ownRule() ? 'Location set for other sites.' : 'Location set.';
  if (wasOff) return `Mocking is on. ${set}`;
  if (!page || (!rule && ownRule())) return set;
  const { mode } = resolve({ config, sites, defaultMode }, page.host);
  return mode === 'mock' ? `${set} Reload the page if it already placed you.` : `${set} ${page.host || 'This page'} still gets ${GETS[mode]}.`;
};
// Choosing a place turns mocking on.
const place = (lat, lng, { name = '', accuracy = shown().accuracy } = {}) => {
  const chosen = { lat: +lat.toFixed(6), lng: +lng.toFixed(6), accuracy, name };
  if (!validPlace(chosen) || !validAccuracy(accuracy)) { say('That isn’t a valid place.', 'error'); return Promise.resolve(); }
  const wasOff = !config.enabled;
  const changes = change(chosen);
  config = { ...config, enabled: true };
  recent = [chosen, ...recent.filter((r) => r.lat !== chosen.lat || r.lng !== chosen.lng)].slice(0, RECENT_MAX);
  $('results').replaceChildren();
  closeName();
  say('');
  return write({ ...changes, config, recent }, placed(wasOff));
};
// Without a zoom, the map keeps the one it has.
const go = (p, zoom) => {
  map?.view(p, zoom);
  return place(p.lat, p.lng, p);
};

$('enabled').onchange = (e) => { config = { ...config, enabled: e.target.checked }; say(''); write({ config }); };

// Coordinates. "Set location" stands out once there is something to set.
const FIELDS = {
  lat: 'Latitude must be a number from -90 to 90.',
  lng: 'Longitude must be a number from -180 to 180.',
  accuracy: 'Accuracy must be a number from 1 to 1,000,000 meters.',
};
const showFieldState = () => {
  const names = Object.keys(FIELDS);
  $('set').classList.toggle('primary', names.some((f) => $(f).value !== String(shown()[f])));
  for (const f of names) if ($(f).validity.valid) $(f).removeAttribute('aria-invalid');
  if (!names.some((f) => $(f).hasAttribute('aria-invalid'))) $('coords-error').textContent = '';
};
$('coords').oninput = showFieldState;
// A pair of coordinates pasted into either field fills both.
$('lat').onpaste = $('lng').onpaste = (e) => {
  const p = parseCoords(e.clipboardData.getData('text'));
  if (!p) return;
  e.preventDefault();
  if (p.error) { say(p.error, 'error'); return; }
  $('lat').value = p.lat;
  $('lng').value = p.lng;
  showFieldState();
};
$('coords').onsubmit = (e) => {
  e.preventDefault();
  const wrong = Object.keys(FIELDS).filter((f) => !$(f).validity.valid);
  for (const f of wrong) $(f).setAttribute('aria-invalid', 'true');
  if (wrong.length) {
    $('coords-error').textContent = FIELDS[wrong[0]];
    $(wrong[0]).focus();
    return;
  }
  const p = { lat: +$('lat').value, lng: +$('lng').value, accuracy: +$('accuracy').value };
  // Only the accuracy changed: it is still the same, named place.
  if (p.lat === shown().lat && p.lng === shown().lng) p.name = shown().name;
  go(p);
};

// Saved and recent places
$('places').onchange = (e) => {
  const [group, i] = e.target.value.split(':');
  const p = (group === 'Saved' ? saved : recent)[i];
  if (p) go(p, 12);
};
const closeName = () => { $('name-form').hidden = true; $('chosen').hidden = false; };
$('save').onclick = () => {
  $('chosen').hidden = true;
  $('name-form').hidden = false;
  $('remove').hidden = !savedHere();
  $('name').value = savedHere()?.name || shown().name || '';
  $('name').select();
};
$('cancel-name').onclick = () => { closeName(); $('save').focus(); };
$('remove').onclick = async () => {
  const gone = savedHere();
  saved = saved.filter((s) => s !== gone);
  closeName();
  $('save').focus();
  say('');
  await write({ saved }, `Removed “${gone.name}”.`);
};
$('name-form').onsubmit = async (e) => {
  e.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  const { lat, lng, accuracy } = shown();
  saved = [...saved.filter((s) => s.name !== name), { name, lat, lng, accuracy }];
  const changes = change({ name });
  closeName();
  $('save').focus();
  say('');
  await write({ saved, ...changes }, `Saved “${name}”.`);
};

// This site
$('site-mode').onchange = async (e) => {
  const key = $('site').textContent;
  const { lat, lng, accuracy, name } = shown();
  closeName();
  reshow(() => {
    sites = { ...sites };
    if (!e.target.value) delete sites[key];
    else sites[key] = e.target.value === 'mock' ? { mode: 'mock', lat, lng, accuracy, name } : { mode: e.target.value };
    scope = 'site';
  });
  say('');
  await write({ sites }, `Updated the rule for ${key}.`);
};
$('scope').onchange = (e) => {
  closeName();
  say('');
  reshow(() => { scope = e.target.value; });
  render();
};
$('reload').onclick = async () => { await chrome.tabs.reload(tab.id); window.close(); };
$('settings').onclick = () => chrome.runtime.openOptionsPage();
$('check').onclick = () => chrome.tabs.create({ url: VERIFY_URL });

// Search. Runs only when submitted: the service does not allow searching as you type.
const lookUp = async (q) => {
  const known = searches.find((s) => s.q.toLowerCase() === q.toLowerCase() && s.server === servers.search);
  if (known) return known.results;
  const { lastSearch = 0 } = await chrome.storage.session.get('lastSearch');
  await new Promise((r) => setTimeout(r, Math.min(SEARCH_GAP_MS, Math.max(0, lastSearch + SEARCH_GAP_MS - Date.now()))));
  await chrome.storage.session.set({ lastSearch: Date.now() });
  const url = new URL(servers.search);
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('limit', '5');
  url.searchParams.set('q', q);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw Object.assign(new Error('search refused'), { status: res.status });
  const results = (await res.json())
    .map((r) => ({ name: String(r.display_name), lat: +r.lat, lng: +r.lon })).filter(validPlace);
  if (results.length) {
    searches = [{ q, server: servers.search, results }, ...searches].slice(0, SEARCHES_MAX);
    await store.set({ searches });
    $('searched').replaceChildren(...searches.map((s) => new Option(s.q)));
  }
  return results;
};
let searching = false;
const busy = (on) => { searching = on; $('search').setAttribute('aria-busy', on); };
$('query').oninput = () => { if (!searching) { $('results').replaceChildren(); say(''); } };
$('clear').onclick = () => { $('query').value = ''; $('query').oninput(); $('query').focus(); };
// Arrow keys move between the field and the results. Escape closes what is open before it closes the popup.
document.onkeydown = (e) => {
  if (e.key === 'Escape') {
    if (!$('name-form').hidden) $('cancel-name').click();
    else if ($('results').firstChild) { closeResults(); $('query').focus(); } else return;
    e.preventDefault();
    return;
  }
  const stops = [$('query'), ...$('results').querySelectorAll('button')];
  const i = stops.indexOf(document.activeElement);
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || i < 0 || stops.length === 1) return;
  e.preventDefault();
  stops[Math.min(stops.length - 1, Math.max(0, i + step))].focus();
};
$('search').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('query').value.trim();
  if (!q || searching) return;
  $('results').replaceChildren();
  const coords = parseCoords(q);
  if (coords?.error) { say(coords.error, 'error'); return; }
  if (coords) { go(coords, 14); return; }
  busy(true);
  say('Searching…');
  try {
    const found = await lookUp(q);
    say(found.length ? 'Pick a result. Search © OpenStreetMap contributors.' : 'No places found. Try another spelling, or click the map.');
    for (const r of found) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = r.name;
      const [title, ...rest] = r.name.split(',');
      for (const [cls, text] of [['title', title], ['detail', rest.join(',').trim()]]) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = text;
        b.append(span);
      }
      b.onclick = () => { go(r, 13); $('query').focus(); };
      const li = document.createElement('li');
      li.append(b);
      $('results').append(li);
    }
  } catch (err) {
    say([403, 429].includes(err.status)
      ? 'The search service refused the request. Wait a while, or choose another one in Settings.'
      : 'Search failed. Check your connection, or click the map.', 'error');
  } finally { busy(false); }
};

const read = async () => {
  const s = await store.get(['config', 'sites', 'saved', 'recent', 'searches', 'servers', 'defaultMode']);
  config = { enabled: false, ...DEFAULT_PLACE, ...(s.config && { name: '' }), ...s.config };
  // A damaged place can't be drawn. Sites get no location until another is chosen.
  if (!validPlace(config)) config = { ...config, ...DEFAULT_PLACE };
  if (!validAccuracy(config.accuracy)) config.accuracy = DEFAULT_PLACE.accuracy;
  ({ sites = {}, saved = [], recent = [], searches = [], defaultMode = 'mock' } = s);
  servers = { ...SERVERS, ...s.servers };
};
// Loaded last: it is by far the largest part, and everything else works without it.
const showMap = async () => {
  const failed = (text) => {
    $('map-loading').hidden = true;
    if (!$('results').firstChild) say(`${text} Search, saved places and coordinates still work.`, 'error');
  };
  let ready = false;
  try {
    const { createMap } = await import('./map.js');
    map = createMap({
      container: $('map'),
      place: shown(),
      zoom: 12,
      data: SERVERS.tiles,
      pictures: servers.tiles === SERVERS.tiles ? '' : servers.tiles,
      onPick: (p) => place(p.lat, p.lng),
      onDrag: (p) => { $('lat').value = +p.lat.toFixed(6); $('lng').value = +p.lng.toFixed(6); },
      onReady: () => { ready = true; $('map-loading').hidden = true; },
      onError: () => { if (!ready) failed('The map didn’t load.'); },
    });
    map.set(shown()); // it may have changed while the map was loading
  } catch {
    failed('This browser can’t show the map.');
  }
};
(async () => {
  [[tab]] = await Promise.all([chrome.tabs.query({ active: true, currentWindow: true }), read()]);
  await askPage();
  render();
  setTimeout(() => document.body.classList.add('ready')); // the switch doesn't animate on opening
  await showMap();
})();
