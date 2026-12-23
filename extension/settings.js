// Shared by the content script, the popup, the settings page and the service
// worker: what is stored, and which setting applies to which site.
//
// chrome.storage.local:
//   config       { enabled, lat, lng, accuracy, name }  the main switch and place
//   defaultMode  'mock' | 'real' | 'block'              sites without a rule
//   sites        { 'example.com': { mode, lat, lng, accuracy, name } }
//   saved        [{ name, lat, lng, accuracy }]
//   recent       [{ name, lat, lng, accuracy }]
//   searches     [{ q, server, results }]               last searches, answered locally when repeated
//   servers      { tiles, search }                      only when changed from the defaults
globalThis.MockLoc = (() => {
  const DEFAULT_PLACE = { lat: 48.85837, lng: 2.294481, accuracy: 20, name: 'Eiffel Tower, Paris' };
  const SERVERS = {
    tiles: 'https://tiles.openfreemap.org/planet', // map data; a server set by the user gives pictures instead
    search: 'https://nominatim.openstreetmap.org/search',
  };
  const VERIFY_URL = 'https://abhi123vj.github.io/mock-location/'; // verify/, published by .github/workflows/pages.yml
  const MODES = ['mock', 'real', 'block'];
  const isNumber = (n, min, max) => typeof n === 'number' && n >= min && n <= max;
  const validPlace = (p) => !!p && isNumber(p.lat, -90, 90) && isNumber(p.lng, -180, 180);
  const validAccuracy = (n) => isNumber(n, 1, 1e6);

  // 'https://www.Example.com/x' or 'example.com' -> 'example.com'. '' when it is not a host.
  const siteKey = (text) => {
    const s = String(text || '').trim();
    try {
      const { hostname } = new URL(s.includes('://') ? s : `http://${s}`);
      return hostname.replace(/^www\./, '').replace(/\.$/, '');
    } catch { return ''; }
  };

  // A rule also covers subdomains. The most specific rule wins.
  const ruleFor = (sites, host) => {
    let key = siteKey(host);
    while (key) {
      if (sites && Object.hasOwn(sites, key)) return { key, ...sites[key] };
      const dot = key.indexOf('.');
      key = dot < 0 ? '' : key.slice(dot + 1);
    }
    return null;
  };

  // What a page on `host` should get. A damaged place becomes 'block', never 'real'.
  const resolve = ({ config, sites, defaultMode } = {}, host = '') => {
    if (!config || !config.enabled) return { mode: 'real' };
    const rule = ruleFor(sites, host);
    const mode = rule ? rule.mode : defaultMode || 'mock';
    if (mode === 'real') return { mode };
    const place = rule ? rule : config;
    if (mode !== 'mock' || !validPlace(place)) return { mode: 'block' };
    return { mode, lat: place.lat, lng: place.lng, accuracy: validAccuracy(place.accuracy) ? place.accuracy : 20 };
  };

  // '48.85, 2.29', '48.85 2.29' or '48.85 N, 2.29 E'.
  // null: not coordinates. { error }: coordinates, but out of range.
  const parseCoords = (text) => {
    const m = String(text).trim().match(/^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]\s*([+-]?\d+(?:\.\d+)?)\s*°?\s*([EW])?$/i);
    if (!m) return null;
    const sign = (letter, negative) => (letter && letter.toUpperCase() === negative ? -1 : 1);
    const place = { lat: +m[1] * sign(m[2], 'S'), lng: +m[3] * sign(m[4], 'W') };
    return validPlace(place) ? place : { error: 'Those coordinates are out of range.' };
  };

  // Saved places and site rules, as a file. Custom services are left out: their addresses can hold keys.
  const writeBackup = ({ saved = [], sites = {} }) => JSON.stringify({ app: 'mock-location', version: 1, saved, sites }, null, 2);
  // Keeps only what is valid and counts the rest. null: not one of our files.
  const readBackup = (text) => {
    let data;
    try { data = JSON.parse(text); } catch { return null; }
    if (data?.app !== 'mock-location' || data.version !== 1) return null;
    let skipped = 0;
    const clean = (p) => ({
      lat: p.lat, lng: p.lng, accuracy: validAccuracy(p.accuracy) ? p.accuracy : DEFAULT_PLACE.accuracy,
      name: typeof p.name === 'string' ? p.name.trim().slice(0, 300) : '',
    });
    const saved = new Map(); // the name is what tells saved places apart
    for (const p of Array.isArray(data.saved) ? data.saved : []) {
      if (validPlace(p) && clean(p).name) saved.set(clean(p).name, clean(p)); else skipped++;
    }
    const sites = [];
    for (const [site, rule] of Object.entries(data.sites || {})) {
      const key = siteKey(site);
      if (!key || !MODES.includes(rule?.mode) || (rule.mode === 'mock' && !validPlace(rule))) skipped++;
      else sites.push([key, rule.mode === 'mock' ? { mode: 'mock', ...clean(rule) } : { mode: rule.mode }]);
    }
    return { saved: [...saved.values()], sites: Object.fromEntries(sites), skipped };
  };

  const label = (p) => p.name || `${p.lat}, ${p.lng}`;

  return { DEFAULT_PLACE, SERVERS, VERIFY_URL, MODES, validPlace, validAccuracy, siteKey, ruleFor, resolve, parseCoords, writeBackup, readBackup, label };
})();
