// Test only. Loaded before page.js to stand in for the browser's permission
// prompt, which automated Chromium refuses at once. Requests stay pending until
// the test calls prompt.answer('granted' | 'denied'), then go to the real API.
(() => {
  const geo = Geolocation.prototype;
  const native = { getCurrentPosition: geo.getCurrentPosition, watchPosition: geo.watchPosition, clearWatch: geo.clearWatch };
  const state = Object.getOwnPropertyDescriptor(PermissionStatus.prototype, 'state').get;
  const query = Permissions.prototype.query;
  const pending = new Map();
  const statuses = [];
  let answered = null;
  let id = 1e6;
  for (const name of ['getCurrentPosition', 'watchPosition']) {
    geo[name] = function (...args) {
      if (answered) return native[name].apply(this, args);
      pending.set(++id, () => native[name].apply(this, args));
      return id;
    };
  }
  geo.clearWatch = function (n) { if (!pending.delete(n)) native.clearWatch.call(this, n); };
  Permissions.prototype.query = async function (d) { const s = await query.call(this, d); statuses.push(s); return s; };
  Object.defineProperty(PermissionStatus.prototype, 'state', {
    configurable: true, get() { return answered ? state.call(this) : 'prompt'; },
  });
  window.prompt = {
    asked: () => pending.size,
    answer: () => {
      answered = true;
      statuses.forEach((s) => s.dispatchEvent(new Event('change')));
      const run = [...pending.values()];
      pending.clear();
      run.forEach((fn) => fn());
    },
  };
})();
