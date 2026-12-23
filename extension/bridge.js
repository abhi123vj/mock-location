// Isolated world: passes the saved settings to page.js, now and on every change.
(() => {
  let latest = null;
  const send = () => {
    if (!latest) return;
    // Pages can read this event, so the saved place is left out while mocking is off.
    const detail = JSON.stringify(latest.enabled ? latest : { enabled: false });
    window.dispatchEvent(new CustomEvent('mockloc:config', { detail }));
  };
  const load = async () => {
    const { config } = await chrome.storage.local.get('config');
    latest = config || { enabled: false };
    send();
  };
  window.addEventListener('mockloc:request', send);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.config) {
      latest = changes.config.newValue || { enabled: false };
      send();
    }
  });
  load();
})();
