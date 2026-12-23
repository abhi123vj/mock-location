// Page world: answers location requests while mocking is on, and hands them to
// the browser's own implementation while it is off.
//
// Rules this file keeps:
//  - Until the settings are known, requests wait. They never fall through.
//  - The browser's permission decides whether a page gets anything at all.
//  - A real position that arrives after mocking was turned on is dropped.
(() => {
  if (!window.isSecureContext || !navigator.geolocation) return;

  // Taken now, because pages (and libraries such as Zone.js) replace these later.
  const { Promise, setTimeout, clearTimeout, TypeError } = window;
  const parse = JSON.parse;
  const getter = (proto, name) => Object.getOwnPropertyDescriptor(proto, name)?.get;
  const detailOf = getter(CustomEvent.prototype, 'detail');

  const REPEAT_MS = 5000; // how often a watch repeats the chosen place
  const SETTINGS_TIMEOUT_MS = 10000;

  // { mode: 'mock', lat, lng, accuracy } | { mode: 'real' } | { mode: 'block' }
  // | { mode: 'lost' } when the extension did not answer | null while unknown.
  let config = null;
  let waiting = [];
  let lostTimer;
  const mode = () => config && config.mode;
  const whenReady = (fn) => {
    if (config) { fn(); return; }
    waiting.push(fn);
    if (waiting.length === 1) lostTimer = setTimeout(() => apply({ mode: 'lost' }), SETTINGS_TIMEOUT_MS);
  };

  const watches = new Map(); // id -> watch, across this window and frames patched from it
  let nextId = 1;

  const apply = (next) => {
    config = next;
    if (!config) return;
    clearTimeout(lostTimer);
    const queued = waiting;
    waiting = [];
    const running = [...watches.values()].filter((w) => w.started);
    queued.forEach((fn) => fn());
    running.forEach((w) => w.start());
  };

  window.addEventListener('mockloc:port', (e) => {
    e.stopImmediatePropagation();
    e.relatedTarget?.addEventListener('mockloc:config', (m) => apply(parse(detailOf.call(m))));
  }, { once: true });

  const install = (win) => {
    const geo = win.navigator.geolocation;
    const proto = win.Geolocation.prototype;
    const native = { get: proto.getCurrentPosition, watch: proto.watchPosition, clear: proto.clearWatch };
    const permissions = win.navigator.permissions;
    const nativeQuery = win.Permissions.prototype.query;
    const stateOf = getter(win.PermissionStatus.prototype, 'state');
    const policy = win.document.featurePolicy;

    const build = (type, fields) => {
      const obj = Object.create(type.prototype);
      for (const [k, v] of Object.entries(fields)) Object.defineProperty(obj, k, { value: v, enumerable: true });
      Object.defineProperty(obj, 'toJSON', { value: () => ({ ...fields }) });
      return obj;
    };
    const makePosition = () => build(win.GeolocationPosition, {
      coords: build(win.GeolocationCoordinates, {
        latitude: config.lat, longitude: config.lng, accuracy: config.accuracy,
        altitude: null, altitudeAccuracy: null, heading: null, speed: null,
      }),
      timestamp: Date.now(),
    });
    const makeError = (code) => build(win.GeolocationPositionError, {
      code, message: code === 1 ? 'User denied Geolocation' : 'Position unavailable',
    });
    // Callbacks run from timers, not our promises, so errors thrown by the page surface normally.
    const fail = (error, code) => { if (error) setTimeout(() => error(makeError(code)), 0); };

    const permission = async () => {
      try {
        if (policy && !policy.allowsFeature('geolocation')) return 'denied';
        return stateOf.call(await nativeQuery.call(permissions, { name: 'geolocation' }));
      } catch { return 'denied'; } // the frame is gone
    };
    // Shows the browser's own prompt. The request is dropped as soon as the
    // person answers, and a position it may bring is never looked at.
    let asking = null;
    const ask = () => {
      asking ??= new Promise((resolve) => {
        let id;
        let status;
        const done = (answer) => {
          status?.removeEventListener('change', onChange);
          native.clear.call(geo, id);
          asking = null;
          resolve(answer);
        };
        const onChange = () => { if (stateOf.call(status) !== 'prompt') done(stateOf.call(status)); };
        id = native.watch.call(geo, () => done('granted'), (e) => done(e.code === 1 ? 'denied' : 'granted'));
        nativeQuery.call(permissions, { name: 'geolocation' }).then((s) => {
          status = s;
          s.addEventListener('change', onChange);
          onChange();
        }, () => {});
      });
      return asking;
    };
    const access = async () => {
      const state = await permission();
      return state === 'prompt' ? ask() : state;
    };

    // Same checks as the browser. Never defer to it here: what it accepts, it answers.
    const check = (self, name, args) => {
      const reject = (why) => { throw new TypeError(`Failed to execute '${name}' on 'Geolocation': ${why}`); };
      if (self !== geo) throw new TypeError('Illegal invocation');
      if (!args.length) reject('1 argument required, but only 0 present.');
      if (typeof args[0] !== 'function') reject("parameter 1 is not of type 'Function'.");
      if (args[1] != null && typeof args[1] !== 'function') reject("parameter 2 is not of type 'Function'.");
      if (args[2] != null && typeof args[2] !== 'object' && typeof args[2] !== 'function') {
        reject("The provided value is not of type 'PositionOptions'.");
      }
    };

    const methods = {
      getCurrentPosition(success, error, options) {
        check(this, 'getCurrentPosition', arguments);
        const go = () => {
          const started = mode();
          if (started === 'real') {
            const guard = (fn) => (result) => { if (mode() === 'real') fn?.(result); else whenReady(go); };
            native.get.call(geo, guard(success), guard(error), options ?? undefined);
          } else if (started === 'mock') {
            access().then((state) => {
              if (mode() !== 'mock') whenReady(go);
              else if (state === 'granted') setTimeout(() => { if (mode() === 'mock') success(makePosition()); else whenReady(go); }, 0);
              else fail(error, 1);
            });
          } else fail(error, started === 'block' ? 1 : 2);
        };
        whenReady(go);
      },
      watchPosition(success, error, options) {
        check(this, 'watchPosition', arguments);
        const w = { id: nextId++, started: false, run: 0 };
        w.stop = () => {
          w.run++; // answers still on their way belong to an older run
          clearTimeout(w.timer);
          if (w.nativeId !== undefined) native.clear.call(geo, w.nativeId);
          w.timer = w.nativeId = undefined;
        };
        w.start = () => {
          w.stop();
          w.started = true;
          const run = w.run;
          if (mode() === 'real') {
            const guard = (fn) => (result) => { if (w.run === run && mode() === 'real') fn?.(result); };
            w.nativeId = native.watch.call(geo, guard(success), guard(error), options ?? undefined);
          } else if (mode() === 'mock') {
            const tick = async () => {
              const state = await access();
              if (w.run !== run || mode() !== 'mock') return;
              if (state !== 'granted') { fail(error, 1); return; }
              setTimeout(() => { if (w.run === run && mode() === 'mock') success(makePosition()); }, 0);
              w.timer = setTimeout(tick, REPEAT_MS);
            };
            tick();
          } else fail(error, mode() === 'block' ? 1 : 2);
        };
        watches.set(w.id, w);
        whenReady(() => { if (watches.has(w.id)) w.start(); });
        return w.id;
      },
      clearWatch(id) {
        const w = watches.get(Number(id));
        if (w) { watches.delete(w.id); w.stop(); }
      },
    };
    const define = (target, name, value) => Object.defineProperty(target, name, {
      value, writable: true, enumerable: true, configurable: true,
    });
    for (const [name, value] of Object.entries(methods)) define(proto, name, value);

    // Permission state is the browser's own, except on blocked sites.
    const queried = new WeakSet();
    define(win.Permissions.prototype, 'query', async function query(descriptor) {
      const status = await nativeQuery.apply(this, arguments);
      if (descriptor?.name === 'geolocation') {
        queried.add(status);
        await new Promise(whenReady);
      }
      return status;
    });
    const redefineGetter = (target, name, wrap) => {
      const original = getter(target, name);
      if (original) Object.defineProperty(target, name, { get: wrap(original), enumerable: true, configurable: true });
    };
    redefineGetter(win.PermissionStatus.prototype, 'state', (original) => function state() {
      const value = original.call(this);
      return mode() === 'block' && queried.has(this) ? 'denied' : value;
    });

    // The <geolocation> element (newer Chromium) hands out positions by itself.
    if (win.HTMLGeolocationElement) {
      const element = win.HTMLGeolocationElement.prototype;
      const made = new WeakMap(); // real position -> { config, position }, so repeated reads match
      redefineGetter(element, 'position', (original) => function position() {
        const real = original.call(this);
        if (!real || mode() === 'real') return real;
        if (mode() !== 'mock') return null;
        if (made.get(real)?.config !== config) made.set(real, { config, position: makePosition() });
        return made.get(real).position;
      });
      redefineGetter(element, 'error', (original) => function error() {
        const real = original.call(this);
        return mode() === 'block' ? makeError(1) : real;
      });
    }

    // A script can reach into a new frame before (or, when the frame's scripts
    // are disabled, without) this file running there.
    // Frames can also be reached by index (window[0]), so each is covered on load.
    win.document.addEventListener('load', (e) => { if ('contentWindow' in e.target) void e.target.contentWindow; }, true);
    for (const type of ['HTMLIFrameElement', 'HTMLFrameElement', 'HTMLObjectElement']) {
      for (const name of ['contentWindow', 'contentDocument']) {
        redefineGetter(win[type].prototype, name, (original) => function () {
          const value = original.call(this);
          cover(name === 'contentWindow' ? value : value?.defaultView);
          return value;
        });
      }
    }
  };

  const covered = new WeakSet();
  const cover = (win) => {
    try {
      if (!win?.isSecureContext || covered.has(win.Geolocation.prototype)) return;
      covered.add(win.Geolocation.prototype);
      install(win);
    } catch { /* another origin: page.js runs there on its own */ }
  };
  cover(window);
})();
