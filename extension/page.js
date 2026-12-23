// Page world: replaces the Geolocation API while mocking is on, and hands
// every call to the browser's own implementation while it is off.
(() => {
  if (!('geolocation' in navigator) || !window.isSecureContext) return;

  const proto = Geolocation.prototype;
  const native = {
    get: proto.getCurrentPosition,
    watch: proto.watchPosition,
    clear: proto.clearWatch,
    query: window.Permissions && Permissions.prototype.query,
  };

  let config = null; // null until the saved settings arrive
  let waiting = [];
  const whenReady = (fn) => (config ? fn() : waiting.push(fn));

  const makePosition = () => {
    const data = {
      latitude: config.lat, longitude: config.lng, accuracy: config.accuracy || 20,
      altitude: null, altitudeAccuracy: null, heading: null, speed: null,
    };
    const build = (type, fields) => {
      const obj = Object.create(type.prototype);
      for (const [k, v] of Object.entries(fields)) Object.defineProperty(obj, k, { value: v, enumerable: true });
      Object.defineProperty(obj, 'toJSON', { value: () => ({ ...fields }) });
      return obj;
    };
    return build(GeolocationPosition, { coords: build(GeolocationCoordinates, data), timestamp: Date.now() });
  };

  // One entry per watchPosition call, so watches survive on/off and location changes.
  const watches = new Map();
  let nextId = 1;

  const stop = (w) => {
    clearInterval(w.timer);
    if (w.nativeId !== undefined) native.clear.call(w.geo, w.nativeId);
    w.timer = w.nativeId = undefined;
  };
  const start = (w) => {
    stop(w);
    if (config.enabled) {
      const emit = () => w.success(makePosition());
      setTimeout(() => { if (watches.has(w.id) && config.enabled) emit(); }, 0);
      w.timer = setInterval(emit, 5000);
    } else {
      w.nativeId = native.watch.call(w.geo, w.success, w.error, w.options);
    }
  };

  const methods = {
    getCurrentPosition(success, error, options) {
      if (typeof success !== 'function') return native.get.apply(this, arguments);
      whenReady(() => {
        if (config.enabled) setTimeout(() => success(makePosition()), 0);
        else native.get.call(this, success, error, options);
      });
    },
    watchPosition(success, error, options) {
      if (typeof success !== 'function') return native.watch.apply(this, arguments);
      const w = { id: nextId++, geo: this, success, error, options };
      watches.set(w.id, w);
      whenReady(() => { if (watches.has(w.id)) start(w); });
      return w.id;
    },
    clearWatch(id) {
      const w = watches.get(id);
      if (w) { watches.delete(id); stop(w); }
    },
  };
  for (const [name, value] of Object.entries(methods)) {
    Object.defineProperty(proto, name, { value, writable: true, enumerable: true, configurable: true });
  }

  // Sites often check the permission before asking for a position.
  if (native.query) {
    const stateOf = Object.getOwnPropertyDescriptor(PermissionStatus.prototype, 'state').get;
    Object.defineProperty(Permissions.prototype, 'query', {
      value: async function query(descriptor) {
        const status = await native.query.apply(this, arguments);
        if (descriptor && descriptor.name === 'geolocation') {
          await new Promise(whenReady);
          Object.defineProperty(status, 'state', {
            get: () => (config.enabled ? 'granted' : stateOf.call(status)),
          });
        }
        return status;
      },
      writable: true, enumerable: true, configurable: true,
    });
  }

  window.addEventListener('mockloc:config', (e) => {
    try { config = JSON.parse(e.detail); } catch { return; }
    const queued = waiting;
    waiting = [];
    const running = [...watches.values()];
    if (queued.length) queued.forEach((fn) => fn());
    else running.forEach(start);
  });
  window.dispatchEvent(new CustomEvent('mockloc:request'));
})();
