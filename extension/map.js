// The popup's map. MapLibre draws it from OpenFreeMap's data in our own style, so
// it shows places and main roads clearly and leaves the rest quiet.
// popup.js loads this file once its controls are ready, and works without it.
import * as maplibre from './vendor/maplibre-gl.mjs';

maplibre.setWorkerUrl(chrome.runtime.getURL('vendor/maplibre-gl-worker.mjs'));

const light = matchMedia('(prefers-color-scheme: light)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const DARK = {
  land: '#1b1d21', green: '#1d2a23', water: '#183441', building: '#23262b', line: '#5d6370',
  minor: '#292c32', middle: '#353a42', major: '#474d58', motorway: '#6b5d43', rail: '#33373f',
  text: '#e8eaed', soft: '#b3b8c1', faint: '#8d939e', halo: '#17191c',
  onWater: '#7fb2c9', onGreen: '#86b897', transit: '#8fb4f0', health: '#f09a9a', culture: '#dcb877',
};
const LIGHT = {
  land: '#f1f2f0', green: '#d9e9d5', water: '#b9d8e6', building: '#e6e7e5', line: '#9aa0aa',
  minor: '#ffffff', middle: '#ffffff', major: '#ffffff', motorway: '#f3d08e', rail: '#d3d6da',
  text: '#1f2226', soft: '#4a4f58', faint: '#676d77', halo: '#ffffff',
  onWater: '#2f6d8a', onGreen: '#39704a', transit: '#2c5fb3', health: '#b03a3a', culture: '#825a10',
};

// English, then any name in Latin letters: MapLibre can't shape Malayalam and similar scripts correctly.
const NAME = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const byZoom = (...stops) => ['interpolate', ['exponential', 1.4], ['zoom'], ...stops];
// Points of interest worth a colour of their own. The data has them from zoom 12 to 14.
const POI = {
  culture: ['attraction', 'museum', 'place_of_worship', 'castle', 'monument', 'stadium', 'theatre', 'art_gallery', 'zoo', 'library', 'college', 'town_hall'],
  parks: ['park', 'garden', 'theme_park', 'golf', 'campsite'], // also business parks that are mapped as parks
  health: ['hospital'],
  stations: ['railway', 'ferry_terminal', 'harbor'],
};
// Street furniture, which would crowd out places people look for.
const POI_NEVER = ['gate', 'lift_gate', 'toll_booth', 'cycle_barrier', 'bollard', 'toilets', 'parking', 'bicycle_parking', 'motorcycle_parking', 'waste_basket', 'recycling', 'drinking_water', 'atm', 'bus'];
const isClass = (...names) => ['in', ['get', 'class'], ['literal', names]];

const vectorStyle = (url, c) => {
  const from = (layer) => ({ source: 'map', 'source-layer': layer });
  const fill = (id, layer, color, more = {}) => ({ id, type: 'fill', ...from(layer), paint: { 'fill-color': color }, ...more });
  const road = (id, color, classes, minzoom, ...width) => ({
    id, type: 'line', ...from('transportation'), minzoom, filter: isClass(...classes),
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': byZoom(...width) },
  });
  const text = (id, layer, color, size, { layout, ...more } = {}) => ({
    id, type: 'symbol', ...from(layer), ...more,
    layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, 'text-padding': 3, ...layout },
    paint: { 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.3 },
  });
  const ranked = { 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] };
  const bold = { 'text-font': ['Noto Sans Bold'] };
  const poi = (id, color, wanted, minzoom, maxRank) => text(id, 'poi', color, 11, {
    minzoom, filter: ['all', wanted, ['has', 'name'], ['<=', ['coalesce', ['get', 'rank'], 1], maxRank]],
    layout: { ...ranked, 'text-field': ['format', '•\n', { 'font-scale': 1.5 }, NAME, {}], 'text-anchor': 'top', 'text-offset': [0, -0.8], 'text-line-height': 1.05 },
  });
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { map: { type: 'vector', url } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      fill('woods', 'landcover', c.green, { filter: isClass('wood', 'grass', 'wetland'), paint: { 'fill-color': c.green, 'fill-opacity': 0.6 } }),
      fill('parks', 'park', c.green, { paint: { 'fill-color': c.green, 'fill-opacity': 0.7 } }),
      fill('water', 'water', c.water),
      { id: 'rivers', type: 'line', ...from('waterway'), paint: { 'line-color': c.water, 'line-width': byZoom(8, 0.6, 14, 2.5) } },
      fill('buildings', 'building', c.building, { minzoom: 14 }),
      road('rail', c.rail, ['rail', 'transit'], 10, 10, 0.8, 16, 2),
      road('minor', c.minor, ['minor', 'service'], 12, 12, 0.5, 14, 2, 18, 14),
      road('middle', c.middle, ['secondary', 'tertiary'], 9, 9, 0.5, 13, 2, 18, 18),
      road('major', c.major, ['primary', 'trunk'], 6, 6, 0.5, 12, 2.2, 18, 22),
      road('motorway', c.motorway, ['motorway'], 5, 5, 0.6, 12, 2.6, 18, 24),
      // 5 and 6 are districts, such as Ernakulam or Wayanad. The data has them from zoom 9.
      { id: 'districts', type: 'line', ...from('boundary'), minzoom: 9, filter: ['all', ['in', ['get', 'admin_level'], ['literal', [5, 6]]], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.line, 'line-opacity': 0.8, 'line-width': 1, 'line-dasharray': [3, 3] } },
      { id: 'borders', type: 'line', ...from('boundary'), filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': c.line, 'line-width': ['match', ['get', 'admin_level'], 2, 1.4, 0.9] } },

      // Names. Later ones win when there isn't room for all.
      text('road-names', 'transportation_name', c.faint, 11, { minzoom: 13, filter: ['!', isClass('path', 'service')], layout: { 'symbol-placement': 'line' } }),
      // Shops, offices, schools, hotels and so on: only up close, and only where there is room.
      poi('other-places', c.soft, ['!', isClass(...Object.values(POI).flat(), ...POI_NEVER)], 15.5, 99),
      poi('culture', c.culture, isClass(...POI.culture), 14, 12),
      poi('park-places', c.onGreen, isClass(...POI.parks), 14, 12),
      poi('health', c.health, isClass(...POI.health), 13, 6),
      poi('stations', c.transit, isClass(...POI.stations), 12, 6),
      text('hills', 'mountain_peak', c.onGreen, 11, { minzoom: 9, filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], 2]], layout: { 'text-field': ['concat', '▲ ', NAME] } }),
      text('park-names', 'park', c.onGreen, 11, { minzoom: 7, filter: isClass('national_park', 'wildlife_refuge', 'nature_reserve'), layout: ranked }),
      text('road-numbers', 'transportation_name', c.faint, 10, { minzoom: 8, filter: ['all', isClass('motorway', 'trunk'), ['has', 'ref']], layout: { 'text-field': ['get', 'ref'], 'symbol-placement': 'line', 'symbol-spacing': 300, 'text-rotation-alignment': 'viewport' } }),
      text('water-names', 'water_name', c.onWater, 11),
      text('river-names', 'waterway', c.onWater, 11, { minzoom: 10, layout: { 'symbol-placement': 'line' } }),
      text('airports', 'aerodrome_label', c.transit, 11, { minzoom: 9, layout: { 'text-field': ['concat', '✈ ', NAME] } }),
      text('areas', 'place', c.faint, 11, { minzoom: 11, filter: isClass('suburb', 'quarter', 'neighbourhood', 'hamlet', 'island'), layout: ranked }),
      text('villages', 'place', c.soft, byZoom(8, 10.5, 14, 13), { minzoom: 8, filter: isClass('village'), layout: ranked }),
      text('towns', 'place', c.soft, byZoom(6, 11, 14, 15), { minzoom: 6, filter: isClass('town'), layout: { ...ranked, 'text-padding': 1 } }),
      text('states', 'place', c.faint, 12, { minzoom: 4, maxzoom: 9, filter: isClass('state', 'province'), layout: { ...ranked, 'text-transform': 'uppercase', 'text-letter-spacing': 0.12 } }),
      text('cities', 'place', c.text, byZoom(4, 11, 8, 14, 14, 18), { minzoom: 3, filter: isClass('city'), layout: { ...ranked, ...bold } }),
      text('countries', 'place', c.text, byZoom(1, 10, 6, 16), { maxzoom: 7, filter: isClass('country'), layout: { ...ranked, ...bold } }),
    ],
  };
};

// Another service's finished map pictures, as set in Settings.
const pictureStyle = (url) => ({
  version: 8,
  sources: { map: {
    type: 'raster', tileSize: 256, maxzoom: 19,
    tiles: (url.includes('{s}') ? ['a', 'b', 'c'] : ['']).map((s) => url.replace('{s}', s).replace('{r}', '')),
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
  } },
  layers: [{ id: 'pictures', type: 'raster', source: 'map' }],
});

// A circle of `accuracy` meters around the place.
const circle = ({ lat, lng, accuracy }) => {
  const dLat = accuracy / 111320;
  const dLng = dLat / Math.max(0.01, Math.cos(lat * Math.PI / 180));
  const ring = Array.from({ length: 65 }, (_, i) => {
    const a = i / 32 * Math.PI;
    return [lng + dLng * Math.cos(a), Math.max(-90, Math.min(90, lat + dLat * Math.sin(a)))];
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } };
};

const PIN = '<svg viewBox="0 0 32 40" aria-hidden="true"><path d="M16 39C16 39 30 25 30 15A14 14 0 0 0 2 15C2 25 16 39 16 39Z"/><circle cx="16" cy="15" r="5"/></svg>';

// pictures: the address of another service's map pictures, or '' for ours.
// onPick(place): clicked, or the pin was dropped. onDrag(place): the pin is moving.
export const createMap = ({ container, place, zoom, data, pictures, onPick, onDrag, onReady, onError }) => {
  let area = circle(place);
  const style = () => {
    const s = pictures ? pictureStyle(pictures) : vectorStyle(data, light.matches ? LIGHT : DARK);
    s.sources.area = { type: 'geojson', data: area };
    const firstName = s.layers.findIndex((l) => l.type === 'symbol');
    s.layers.splice(firstName < 0 ? s.layers.length : firstName, 0,
      { id: 'area', type: 'fill', source: 'area', paint: { 'fill-color': '#3fbf7f', 'fill-opacity': 0.18 } },
      { id: 'area-edge', type: 'line', source: 'area', paint: { 'line-color': '#3fbf7f', 'line-width': 1 } });
    return s;
  };
  const map = new maplibre.Map({
    container, style: style(), center: [place.lng, place.lat], zoom, maxZoom: 18.5,
    dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0,
    fadeDuration: still.matches ? 0 : 150, attributionControl: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibre.AttributionControl({ compact: false }), 'bottom-right');
  light.addEventListener('change', () => { if (!pictures) map.setStyle(style()); });
  map.once('load', onReady);
  map.on('error', (e) => onError(e.error));

  const element = document.createElement('div');
  element.className = 'pin';
  element.innerHTML = PIN;
  const marker = new maplibre.Marker({ element, anchor: 'bottom', draggable: true }).setLngLat([place.lng, place.lat]).addTo(map);
  // It does nothing on Enter; the coordinate fields are the keyboard's way to move it.
  element.removeAttribute('tabindex');

  const at = (p) => { const w = p.wrap(); return { lat: w.lat, lng: w.lng }; };
  const mark = (p) => { area = circle(p); map.getSource('area')?.setData(area); };
  let { accuracy } = place;
  map.on('click', (e) => { if (!element.contains(e.originalEvent.target)) onPick(at(e.lngLat)); });
  marker.on('dragstart', () => element.classList.add('lifted'));
  marker.on('drag', () => { const p = at(marker.getLngLat()); mark({ ...p, accuracy }); onDrag(p); });
  marker.on('dragend', () => { element.classList.remove('lifted'); onPick(at(marker.getLngLat())); });

  return {
    set: (p) => { ({ accuracy } = p); marker.setLngLat([p.lng, p.lat]); mark(p); },
    view: (p, to = map.getZoom()) => {
      const target = { center: [p.lng, p.lat], zoom: to };
      if (!still.matches && map.getBounds().contains(target.center)) map.easeTo({ ...target, duration: 300 });
      else map.jumpTo(target);
    },
  };
};
