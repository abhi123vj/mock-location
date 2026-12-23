<div align="center">

<img src="design/icon.svg" alt="" width="96">

# Mock Location

**A browser extension that lets you choose the location websites see.**<br>
Pick a place on a map, and sites you allow to use your location get that place instead of the real one.

[![CI](https://github.com/abhi123vj/mock-location/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/abhi123vj/mock-location/actions/workflows/ci.yml)

**[Download the latest version](https://github.com/abhi123vj/mock-location/releases/latest)**

[Install](#install) · [Use](#use) · [Limits](#limits) · [Troubleshooting](#troubleshooting) · [Privacy](PRIVACY.md) · [Development](#development)

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/popup-light.png">
  <img src="docs/popup-dark.png" alt="The Mock Location popup, with an on/off switch, search field, map, chosen place, coordinates and a menu for the current site" width="380">
</picture>

</div>

## Features

- **Choose a place your way:** click the map, search by name, or paste coordinates.
- **Save places**, switch between them, and export them to share or move to another browser.
- **Set rules for each site:** its own place, your real location, or no location at all.
- **See what the current tab really gets**, including when the browser blocks the site or the tab needs a reload.
- **No account, analytics or ads.** Your places and settings stay on your device.

It changes only the location the browser hands out. It does not hide your IP address; see [Limits](#limits).

Made for Brave, Chrome, Edge and other Chromium browsers, version 119 or newer. It does not support Firefox or Safari.

## Install

1. Download the zip from the [latest release](https://github.com/abhi123vj/mock-location/releases/latest) and unzip it into a folder you will keep.
2. Open `brave://extensions` (or `chrome://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose that folder. If you cloned this repository, choose its `extension` folder.
5. Pin **Mock Location** to the toolbar.
6. Reload any tabs that were already open.

A welcome page opens the first time and walks you through choosing a place and testing it.

The browser loads the extension from this folder, so don't move or delete it. It doesn't update by itself: to update, replace the folder's contents with the new version, then click the reload icon on the extensions page. To use it in private windows, open the extension's **Details** and turn on **Allow in Incognito** (or **Allow in Private**).

## Use

Click the toolbar button, or press `Alt+Shift+L`, then choose a place in any of these ways:

- Click the map, or drag the pin. The button under **+** and **−** makes the map bigger.
- Search for a city, country or address.
- Paste coordinates such as `48.85837, 2.294481` or `33.86 S, 151.2 E` into the search box.
- Enter latitude, longitude and accuracy, then click **Set location**. Pasting a pair of coordinates into either field fills both.
- Pick a saved or recent place from the **Saved** menu. Click the star to save the current one, or to remove it.

Choosing a place turns mocking on. The switch at the top turns it off.

The line under the title says what the current tab really gets. If it says **Not active in this tab**, reload the tab.

### Different places for different sites

The menu at the bottom of the popup sets a rule for the site you are on:

| Choice | The site gets |
| --- | --- |
| Same as other sites | Whatever sites without a rule get |
| Its own place | A place of its own, starting with the one chosen now |
| Real location | Your real location, if you allow it |
| No location | Nothing, as if you had blocked it |

When a site has its own place, two buttons above the map choose which place you see and change: the site's, or the one for **Other sites**.

**Site rules and settings** lists every rule, and sets what sites without a rule get. To mock only a few sites, set that to your real location. All rules apply only while the main switch is on.

Settings can also export saved places and site rules to a file, and import them. Custom map and search addresses are not in the file, because they can contain keys.

The toolbar badge shows `ON`, `REAL` (this site gets your real location) or `NONE` (this site gets no location).

## Permission questions

The browser still decides whether a site may use your location:

- **You allowed it:** the site gets the chosen place.
- **You blocked it:** the site gets nothing.
- **You haven't decided:** the browser asks you, as usual. If you allow it, the site gets the chosen place. The permission is a normal one, so the site keeps it after you turn mocking off.

## Check that it works

Click **Test it** in the popup. It opens the [test page](https://abhi123vj.github.io/mock-location/), which shows what a site gets. Compare the result with the popup.

To run the page on your own computer instead:

```sh
npm run verify
```

Open the address it prints in the browser that has the extension, and compare the result with the popup. The page asks in several ways, including from inside frames. It needs [Node.js](https://nodejs.org) 22 or newer. `verify/index.html` is a single file, so you can also put it on any HTTPS site.

## Limits

- **Your IP address still shows roughly where you are.** This extension changes only the location the browser hands out. Changing your IP address takes a VPN or proxy.
- Your time zone and language don't change, and a site can compare them with your location.
- A site can detect that an extension is answering, and a site built to get around it may succeed. This is not an anonymity tool.
- Google and YouTube sign-in pages are never covered, and neither are the browser's own pages. If you allowed location there, those pages can get the real one.
- Tabs that were open when the extension was installed, updated or reloaded need a reload. Until then they can get your real location.
- A site that already placed you may remember it. Reload the page, or clear the site's data.
- Altitude, heading and speed are reported as unknown.

## Troubleshooting

| Problem | Try |
| --- | --- |
| The site still shows my real area | Check the line under the title in the popup. If it says **Active**, the site is probably using your IP address, your account or a remembered place. |
| "Not active in this tab" | Reload the tab. Browser pages and Google sign-in pages can't be covered. |
| "Blocked in your browser's site settings" | Click the icon left of the address, and allow **Location** for the site. |
| "Isn't secure (HTTP)" | Browsers give no location to pages without HTTPS. |
| The map or search doesn't work | OpenFreeMap (map) or OpenStreetMap (search) may be busy or refusing requests. Coordinates and saved places still work. You can choose other services in Settings. |

## Permissions

| What the browser lists | Why |
| --- | --- |
| Read and change your data on all websites | Any site can ask for your location, so a script has to run on all of them. It replaces the location functions and does not read page content. |
| Storage (no warning shown) | Keeps your places, rules and settings on your device. |

See [PRIVACY.md](PRIVACY.md) for what is stored and sent.

## Map and search services

The map comes from [OpenFreeMap](https://openfreemap.org), which is free, needs no key and allows commercial use, but [promises no uptime](https://openfreemap.org/tos/). It sends map data, and `extension/map.js` decides what is drawn and in which colours. Its attribution must stay visible.

Search uses OpenStreetMap's free public server. If you publish or change this extension, **you are responsible for following its rules**: the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/). In short:

- Search is limited to **1 request a second for all users of the app together**, and searching as you type is forbidden. The extension searches only when you submit, waits a second between searches, and reuses recent results. That limits each user, not all users together.
- Requests must identify the app. Browsers don't let the extension's pages do that by default, so these requests are currently **not identified**.

For anything beyond personal or small-scale use, deploy the ready-made proxy in [search-proxy/](search-proxy/README.md) or use a commercial provider, and change `SERVERS` in `extension/settings.js`. Users can also change both in Settings, where the map takes the address of a picture-based service.

## Separate browser profile (optional, Linux)

`mock-browser.sh` opens Brave or Chromium with its own profile and the extension already loaded, so your everyday browser is not affected.

```sh
./mock-browser.sh https://www.openstreetmap.org   # open it
./mock-browser.sh --install                       # add it to the applications menu
```

The profile is kept in `~/.local/share/mock-browser`. Set `MOCK_BROWSER_PROFILE` to use another folder.

## Development

The extension has no build step and no runtime dependencies beyond the bundled MapLibre GL JS 6.23.1. Edit the files in `extension/`, click the reload icon on the extensions page, then reload the tab you are testing.

| File | Role |
| --- | --- |
| `page.js` | Runs inside every page and answers its location requests. |
| `bridge.js` | Content script. Works out what the page should get, and tells `page.js`. |
| `settings.js` | Shared rules: what is stored, and which setting applies to which site. |
| `popup.*`, `options.*` | The popup and the settings page. |
| `theme.css` | Colours, spacing and controls shared by both. Dark first; light follows the system. |
| `welcome.*` | The page that opens after installing. |
| `background.js` | Toolbar badge, and opening the welcome page. |
| `map.js` | The popup's map: its style, the pin and the accuracy circle. |
| `icons/` | The logo at each size, drawn from `design/`. |
| `vendor/` | MapLibre, which draws the map, and the licenses. |

### Tests

```sh
npm install                              # playwright-core, used only for tests
npx playwright-core install chromium     # once
npm test                                 # about 30 seconds
```

The tests load the real extension in Chromium. They use a local server and don't contact the map or search services. Set `CHROMIUM_PATH` to test another browser. `npm run screenshots` updates the pictures in `docs/`.

GitHub runs the tests for every pull request and every push to `main` or `new-logo` (`.github/workflows/ci.yml`).

### Logo

The logo is `design/icon.svg`. `design/icon-small.svg` is a bolder version for 16 and 32 pixels. After changing either, run `npm run icons` to redraw `extension/icons/`. It uses the same Chromium as the tests.

## Publish

1. Settle the map and search services, as described above.
2. Check that the [test page](https://abhi123vj.github.io/mock-location/) opens. `.github/workflows/pages.yml` publishes it once **Settings > Pages > Source** is set to **GitHub Actions**.
3. Raise `version` in `extension/manifest.json`, and push it.
4. Push a tag with the same number, such as `v1.2.0`. `.github/workflows/release.yml` runs the tests, then publishes a GitHub release with `mock-location-<version>.zip`. To build the zip yourself, run `./build.sh` (needs `zip`).
5. Upload the zip in the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole). The texts are in [STORE.md](STORE.md), and the store also asks for [PRIVACY.md](PRIVACY.md) as a web page.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems and location leaks privately, as described in [SECURITY.md](SECURITY.md).

## Credits

Map data and search © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. Map tiles by [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://www.openmaptiles.org). Maps drawn with [MapLibre](https://maplibre.org), under the license in `extension/vendor/LICENSE-maplibre`.

## License

[MIT](LICENSE). MapLibre, in `extension/vendor/`, has its own BSD 3-Clause license, and the icon shapes from [Lucide](https://lucide.dev) are under the ISC license.
