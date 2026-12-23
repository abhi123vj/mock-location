// Shows on the toolbar icon whether mocking is on, and answers content scripts.
importScripts('settings.js');

const refresh = async () => {
  const { config, defaultMode } = await chrome.storage.local.get(['config', 'defaultMode']);
  const on = !!config?.enabled;
  await chrome.action.setBadgeBackgroundColor({ color: '#188038' });
  await chrome.action.setBadgeText({ text: on ? 'ON' : '' });
  await chrome.action.setTitle({
    title: !on ? 'Mock Location: off'
      : (defaultMode || 'mock') !== 'mock' ? 'Mock Location: on for chosen sites'
        : `Mock Location: ${MockLoc.label(config)}`,
  });
};
chrome.runtime.onInstalled.addListener(({ reason }) => {
  refresh();
  if (reason === 'install') chrome.tabs.create({ url: 'welcome.html' });
});
chrome.runtime.onStartup.addListener(refresh);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.config || changes.defaultMode)) refresh();
});

// Sites with their own rule get their own badge, so ON always means "mocked here".
const BADGES = { mock: ['ON', '#188038'], real: ['REAL', '#b3261e'], block: ['NONE', '#5f6368'] };

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return false;
  if (message.type === 'top-host') {
    chrome.tabs.sendMessage(tabId, { type: 'host' }, { frameId: 0 }).then(reply, () => reply(''));
    return true;
  }
  if (message.type === 'site-mode') {
    // Clearing with null brings the general badge back.
    const [text, color] = BADGES[message.mode] || [null, '#188038'];
    chrome.action.setBadgeText({ tabId, text }).catch(() => {}); // the tab may be gone
    chrome.action.setBadgeBackgroundColor({ tabId, color }).catch(() => {});
  }
  return false;
});
