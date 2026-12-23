const $ = (id) => document.getElementById(id);
let config = { enabled: false, lat: 48.85837, lng: 2.294481, accuracy: 20 };

const map = L.map('map', { zoomControl: true });
L.Icon.Default.imagePath = 'vendor/images/';
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, attribution: '© OpenStreetMap contributors',
}).addTo(map);
const marker = L.marker([config.lat, config.lng], { draggable: true });

const render = () => {
  $('enabled').checked = config.enabled;
  $('state').textContent = config.enabled ? 'On' : 'Off';
  $('lat').value = config.lat;
  $('lng').value = config.lng;
  $('accuracy').value = config.accuracy;
  marker.setLatLng([config.lat, config.lng]);
  $('status').textContent = config.enabled
    ? 'Websites see the pinned location. Reload a page if it has already placed you.'
    : 'Websites get your real location, if you allow it.';
};
const save = async (changes) => {
  config = { ...config, ...changes };
  await chrome.storage.local.set({ config });
  render();
};
// Choosing a place turns mocking on.
const place = (lat, lng, extra = {}) => {
  const p = L.latLng(lat, lng).wrap();
  return save({ enabled: true, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), ...extra });
};

$('enabled').onchange = (e) => save({ enabled: e.target.checked });
map.on('click', (e) => place(e.latlng.lat, e.latlng.lng));
marker.on('dragend', () => { const p = marker.getLatLng(); place(p.lat, p.lng); });

$('coords').onsubmit = (e) => {
  e.preventDefault();
  place(+$('lat').value, +$('lng').value, { accuracy: +$('accuracy').value });
  map.setView([config.lat, config.lng]);
};

$('search').onsubmit = async (e) => {
  e.preventDefault();
  const q = $('query').value.trim();
  if (!q) return;
  $('results').replaceChildren();
  const m = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (m) {
    if (Math.abs(m[1]) > 90 || Math.abs(m[2]) > 180) { $('status').textContent = 'Those coordinates are out of range.'; return; }
    place(+m[1], +m[2]);
    map.setView([+m[1], +m[2]], 15);
    return;
  }
  $('status').textContent = 'Searching…';
  try {
    const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(q));
    if (!res.ok) throw new Error(res.status);
    const found = await res.json();
    $('status').textContent = found.length ? 'Pick a result.' : 'No places found.';
    for (const r of found) {
      const b = document.createElement('button');
      b.textContent = r.display_name;
      b.onclick = () => {
        $('results').replaceChildren();
        place(+r.lat, +r.lon);
        map.setView([+r.lat, +r.lon], 15);
      };
      const li = document.createElement('li');
      li.append(b);
      $('results').append(li);
    }
  } catch {
    $('status').textContent = 'Search failed. Check your connection, or click the map.';
  }
};

chrome.storage.local.get('config').then((saved) => {
  config = { ...config, ...saved.config };
  map.setView([config.lat, config.lng], 13);
  marker.addTo(map);
  render();
});
