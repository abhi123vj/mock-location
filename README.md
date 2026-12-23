# Mock Location

A browser extension that lets you choose the location websites see. Pick a place on a map, and any site that asks for your location gets that place instead of the real one.

Works in Brave, Chrome, Edge and other Chromium browsers, version 119 or newer. It does not support Firefox.

## Install

1. Open `brave://extensions` (or `chrome://extensions`, `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `extension` folder.
4. Pin **Mock Location** to the toolbar.
5. Reload any tabs that were already open.

The browser remembers the extension after a restart. It loads from this folder, so don't move or delete the folder.

## Use

Click the toolbar button, or press `Alt+Shift+L`, then choose a place in any of these ways:

- Click the map, or drag the pin.
- Search for a place by name.
- Paste coordinates such as `48.85837, 2.294481` into the search box.
- Enter latitude, longitude and accuracy, then click **Set**.

Choosing a place turns mocking on, and the button shows an **ON** badge. Use the switch at the top to turn it off, and sites go back to asking for your real location.

## Limits

- Only the browser's Geolocation API is changed. Sites can still estimate your location from your IP address; changing that takes a VPN or proxy.
- While mocking is on, sites get the chosen place without a permission prompt.
- The setting applies to every site at once, except Google and YouTube sign-in pages, which are left alone.
- A site can detect that the location is being mocked if it looks for it.
- If a page has already placed you, reload it.

## Separate browser profile (optional, Linux)

`mock-browser.sh` opens Brave or Chromium with its own profile and the extension already loaded, so your everyday browser is not affected.

```sh
./mock-browser.sh https://www.openstreetmap.org   # open it
./mock-browser.sh --install                       # add it to the applications menu
```

The profile is kept in `~/.local/share/mock-browser`. Set `MOCK_BROWSER_PROFILE` to use another folder.

## Development

There is no build step for development. Edit the files in `extension/`, click the reload icon on the extensions page, then reload the tab you are testing.

| File | Role |
| --- | --- |
| `popup.html`, `popup.js`, `popup.css` | The map and controls. Saves the settings to `chrome.storage.local`. |
| `bridge.js` | Content script that passes the settings to the page. |
| `page.js` | Runs inside the page and replaces the Geolocation API. |
| `background.js` | Updates the toolbar badge and tooltip. |
| `vendor/` | Leaflet 1.9.4, which draws the map. |

A content script cannot change the page's own `navigator.geolocation`, and a script in the page cannot read extension storage. That is why `bridge.js` and `page.js` are separate.

## Publish

1. Raise `version` in `extension/manifest.json`.
2. Run `./build.sh` (needs `zip`). It writes `dist/mock-location-<version>.zip`.
3. Upload the zip in the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole). The store asks for a privacy policy; see [PRIVACY.md](PRIVACY.md).

## Credits

Map data and search © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Maps drawn with [Leaflet](https://leafletjs.com), under the license in `extension/vendor/LICENSE`.

## License

[MIT](LICENSE). Leaflet, in `extension/vendor/`, has its own BSD 2-Clause license.
