// Shows on the toolbar icon whether mocking is on.
const refresh = async () => {
  const { config } = await chrome.storage.local.get('config');
  const on = !!(config && config.enabled);
  await chrome.action.setBadgeBackgroundColor({ color: '#188038' });
  await chrome.action.setBadgeText({ text: on ? 'ON' : '' });
  await chrome.action.setTitle({
    title: on ? `Mock Location: ${config.lat.toFixed(5)}, ${config.lng.toFixed(5)}` : 'Mock Location: off',
  });
};
chrome.runtime.onInstalled.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
chrome.storage.onChanged.addListener(refresh);
