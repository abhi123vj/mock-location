// Opened once, after installing. Ticks each step when it is really done.
const done = (id, yes) => document.getElementById(id).classList.toggle('done', !!yes);
const check = async () => {
  done('pin', (await chrome.action.getUserSettings()).isOnToolbar);
  done('choose', (await chrome.storage.local.get('config')).config?.enabled);
};
document.getElementById('check').onclick = () => chrome.tabs.create({ url: MockLoc.VERIFY_URL });
chrome.storage.onChanged.addListener(check);
setInterval(check, 1000); // the browser doesn't report pinning in every version
check();
