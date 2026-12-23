// Isolated world: works out what this page should get, and tells page.js now
// and on every change. Pages cannot see or forge these messages: they travel on
// a detached element that only page.js is handed, before any page script runs.
(() => {
  const KEYS = ['config', 'sites', 'defaultMode'];
  const port = document.createElement('i');
  window.dispatchEvent(new MouseEvent('mockloc:port', { relatedTarget: port }));

  let sent;
  let current = null;
  const send = (config) => {
    current = config;
    const detail = JSON.stringify(config);
    if (detail === sent) return;
    sent = detail;
    port.dispatchEvent(new CustomEvent('mockloc:config', { detail }));
  };

  // Rules follow the site in the address bar, so frames look up the top page.
  const hostOf = (origin) => { try { return new URL(origin).hostname; } catch { return ''; } };
  const siteHost = async () => {
    if (window === window.top) return location.hostname || hostOf(self.origin);
    const top = [...location.ancestorOrigins].pop();
    if (hostOf(top)) return hostOf(top);
    // Hidden from this frame by its referrer policy: ask the top page instead.
    return (await chrome.runtime.sendMessage({ type: 'top-host' }).catch(() => '')) || '';
  };
  const host = siteHost();

  let badged = false;
  let turn = 0;
  const load = async () => {
    const mine = ++turn;
    let next = { mode: 'block' }; // unreadable settings must not mean "real"
    let ruled = false;
    try {
      const [name, stored] = await Promise.all([host, chrome.storage.local.get(KEYS)]);
      next = MockLoc.resolve(stored, name);
      ruled = !!stored.config?.enabled && (!!MockLoc.ruleFor(stored.sites, name) || next.mode !== 'mock');
    } catch { /* keep 'block' */ }
    if (mine !== turn) return; // a newer change is already being read
    send(next);
    if (window === window.top && (ruled || badged)) {
      badged = ruled;
      chrome.runtime.sendMessage({ type: 'site-mode', mode: ruled ? next.mode : null }).catch(() => {});
    }
  };

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && KEYS.some((k) => k in changes)) load();
  });
  // Pages kept for the back button miss changes, so they start over when shown again.
  window.addEventListener('pagehide', (e) => { if (e.persisted) send(null); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) load(); });

  // The popup asks the top frame whether, and how, this tab is covered.
  if (window === window.top) {
    chrome.runtime.onMessage.addListener((message, sender, reply) => {
      if (message.type === 'host') { host.then(reply); return true; }
      if (message.type !== 'status') return false;
      (async () => {
        const state = await navigator.permissions.query({ name: 'geolocation' }).then((s) => s.state, () => 'denied');
        reply({ host: await host, mode: current?.mode, permission: state, secure: window.isSecureContext });
      })();
      return true;
    });
  }
  load();
})();
