# Final report: version 1.1.0

23 December 2026. Nothing has been committed or published.

## Outcome

Version 1.0.0 gave websites the real location in several ordinary situations while showing `ON`. Every such leak that was reproduced is fixed and has a test, with the limits listed below.

**Before publishing**, one decision is needed: which map and search services to use. OpenStreetMap's free servers allow one search a second for all users together and require requests that identify the app. This extension's requests don't.

## Changes

**Reliability:** frames, new windows and the `<geolocation>` element are covered. Pages can no longer read the settings or switch mocking off. Browser permission is respected. Late real positions are dropped.

**Features:** saved and recent places, site rules, a settings page, a status for the current tab, a badge per site, better search, and a verification page.

**Permissions:** reduced. Access to `nominatim.openstreetmap.org` was removed and none was added.

**Dependencies:** none in the extension. `playwright-core` 1.66.1 is used for tests only.

### Behaviour that changed for existing users

- Sites that haven't been allowed or blocked now trigger the browser's permission question. Version 1.0.0 answered without asking.
- Sites the user blocked now get nothing. Version 1.0.0 gave them the chosen place.
- The stored place and switch carry over from 1.0.0.

## Test results

| Check | Result |
| --- | --- |
| Full suite, Chromium 161 | 46 passed, 0 failed, 0 skipped |
| Core, frame and site tests, Brave 158 | 20 passed, 0 failed |
| Frame tests against 1.0.0, to prove they detect the leaks | 0 of 6 passed, as expected |
| Manifest: valid, files exist, only `storage` | Passed, part of the suite |
| Store package | Built. Not uploaded |
| One live search and map load | Worked |
| Linting, type checks | Not applicable: the project has no such setup. Files were syntax-checked |

The suite covers coordinates, accuracy, both location functions, switching on and off, several tabs, navigation, frames, permission states, storage, browser restart, a stopped service worker, invalid input and search failures.

### Not tested

- **The browser's real permission question.** Automated Chromium refused it instantly, even without the extension. The logic was tested with a stand-in (`tests/fake-prompt.js`). **Check it by hand:** run `npm run verify`, open the page in a fresh profile with mocking on, click the button, and choose Allow. The page should show the chosen place.
- Real location hardware. The "real" position was emulated.
- Chrome and Edge release builds, Windows, macOS, and Chrome 119.
- Private windows, `file:` pages, fenced frames and prerendered pages.
- Real sites such as Google Maps.
- Updating an installed 1.0.0 in place.

## Remaining limitations and risks

| Risk | Level | Note |
| --- | --- | --- |
| Map or search blocked by OpenStreetMap | High at scale | Decision above |
| Tabs not reloaded after installing or updating can give the real location | Medium | The popup says so for the current tab only |
| Sites keep a real permission after mocking is turned off | Medium | Normal browser behaviour, now documented |
| A page built to get around the extension | Medium | Not preventable with this approach |
| A new way to get location appears in Chromium | Medium | Run the tests on new versions |
| Google and YouTube sign-in pages can get the real location if allowed there | Low | Kept from 1.0.0 |
| IP address, time zone and language still point to the real place | Certain | Out of scope, documented |

## Verify it yourself

```sh
npm install
npx playwright-core install chromium
npm test
npm run verify
```
