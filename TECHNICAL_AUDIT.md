# Technical audit

Audited: version 1.0.0 (commit `4c3bf1b`). Line numbers refer to that commit. "Reproduced" means observed in Chromium 161 with an emulated device at 11.111, 22.222 standing in for the real location.

## Architecture

```
popup.js ──► chrome.storage.local ──► bridge.js ──────► page.js ──► website
                     │                (isolated world)  (page world)
                     └──► background.js (badge)
```

- `page.js` replaces `getCurrentPosition`, `watchPosition`, `clearWatch` and `permissions.query` before page scripts run.
- `bridge.js` reads storage, which `page.js` can't, and passes changes on.
- Pages don't depend on the service worker, so its suspension can't stop mocking.

This design is sound for Manifest V3 and was kept.

## Reliability findings in 1.0.0

| # | Severity | Finding | Evidence | Now |
| --- | --- | --- | --- | --- |
| 1 | Critical | **Real location leaks through `about:blank`, `srcdoc` and `blob:` frames and new empty windows.** The scripts were not declared for them (`manifest.json`, `content_scripts`). | Reproduced: 11.111 (`blob:` inferred, same cause) | Fixed with `match_origin_as_fallback` |
| 2 | Critical | **Leaks through sandboxed frames without scripts**, which a parent page can reach into. | Reproduced: 11.111 | Fixed: the parent's copy covers them. See the remaining gap below |
| 3 | Critical | **Leaks through the `<geolocation>` element**, a newer way to get a position without `navigator.geolocation`. | Reproduced: 11.111 | Fixed |
| 4 | Critical | **Any page could turn mocking off** by sending the public `mockloc:config` event (`page.js:94`). | Reproduced: 11.111 | Fixed: private channel |
| 5 | High | **Any page could read the chosen place** without asking for location (`bridge.js:4-9`). | Reproduced | Fixed: private channel |
| 6 | High | **Refused permission was overridden**: the query always said "granted" and a position was given (`page.js:56`, `page.js:85`). Frames without `allow="geolocation"` got one too. | Reproduced | Fixed: the browser's state decides |
| 7 | High | A real request in progress when mocking was turned on still delivered the real position (`page.js:57`). | Reproduced | Fixed: dropped and asked again |
| 8 | High | After `document.open()`, a page no longer heard about changes, so turning mocking on had no effect. | Reproduced: 11.111 | Fixed: the channel is not attached to the document |
| 9 | Medium | Pages kept for the back button could return with old settings. | By reading | Fixed: they wait for current settings |
| 10 | Medium | If settings never arrived, requests waited forever (`page.js:16`). | By reading | Fixed: "unavailable" after 10 seconds |
| 11 | Medium | Tabs open before installation are not covered, and the popup didn't say so. | By design | Popup now says so and offers a reload |
| 12 | Low | A damaged stored place could break the badge (`background.js:8`) or produce invalid positions. | By reading | Fixed: checked, and never treated as "real" |

## How it works now

**Private channel.** When a page starts, `bridge.js` creates an element that is never added to the page and hands it to `page.js` before page scripts run. Settings travel only on that element.

**Waiting.** Until settings are known, requests wait. They never fall through to the real location.

**Permission.** The table shows what a page gets while mocking is on:

| Browser permission | `permissions.query` | Position |
| --- | --- | --- |
| Granted | `granted` | The chosen place |
| Denied or revoked | `denied` | `PERMISSION_DENIED` |
| Frame without `allow="geolocation"` | Whatever the browser says | `PERMISSION_DENIED` |
| Not asked yet | `prompt` | The browser asks. After "allow", the chosen place |

To show the prompt, the extension starts a real request and cancels it as soon as the person answers. The browser may begin locating the device in that moment. The result is ignored.

This changes 1.0.0, which skipped the prompt. The benefit is that a refusal is a refusal. The cost is that a site then holds a real permission, which matters after mocking is turned off and in places the extension doesn't cover.

**Site rules** follow the site in the address bar, so an embedded map obeys the page it is in. If a frame's referrer policy hides that site, it asks the top page through the service worker.

## Coverage

| Context | Covered | Tested |
| --- | --- | --- |
| HTTPS pages, same-origin and cross-origin frames | Yes | Yes (on `localhost`, which browsers treat as secure) |
| `about:blank`, `srcdoc`, `blob:` frames, new empty windows | Yes | Yes |
| Sandboxed same-origin frames without scripts | Yes, once loaded | Yes |
| `<geolocation>` element | Yes | Yes, `position` on success |
| HTTP pages | Not needed: browsers give no location | Popup message by reading only |
| Workers | Not needed: they have no geolocation | No |
| Google and YouTube sign-in pages | **No**, deliberately, so sign-in keeps working | By reading |
| Browser pages, Chrome Web Store, other extensions | **No**, extensions can't run there | `chrome://` only |
| Tabs not reloaded after install, update or reload of the extension | **No** | By design |
| Fenced frames, prerendered pages, `file:` pages, private windows | Unknown | No |

### Remaining gaps

- **It is not a wall against a hostile page.** The replacement lives in the page. A page that alters built-in functions, or reaches a sandboxed frame by index before it has loaded, might get around it.
- **It is detectable.** For example, the functions no longer print as `[native code]`. Hiding that was not attempted, because it starts a race that can't be won and shouldn't be promised.
- `PermissionStatus` doesn't send a `change` event when a site rule switches to or from "No location".
- Chrome 119, the oldest version allowed, was not tested. The popup's colours use `light-dark()`, which needs 123, so it will look plainer before that.

## `chrome.debugger` compared

The DevTools Protocol command `Emulation.setGeolocationOverride` changes the position inside the browser engine.

| | Script in the page (current) | `chrome.debugger` |
| --- | --- | --- |
| Coverage | Listed above | Deeper, including pages that attack the script |
| Detectable by the page | Yes | Harder |
| Warning | Page access at install | Page access, plus a [bar in every window](https://developer.chrome.com/docs/extensions/reference/api/debugger) while attached |
| Reliability | Runs before page scripts | The user can cancel the bar and end it. Must attach to each tab, with a gap at first load |
| Site rules by frame | Simple | Harder |
| Store and trust cost | Low | High: full control of attached tabs |

**Decision:** keep the current approach. A debugger mode could be a separate, opt-in developer feature later. GeoSpoof uses it that way, for the time zone, though its Chromium build requires the permission from everyone.

## Privacy and security

| Question | Answer |
| --- | --- |
| Do coordinates leave the browser? | Only to sites that ask and are allowed, and indirectly to the map server as the area being viewed |
| Do searches go to third parties? | Yes, to OpenStreetMap, when submitted. Results for the last 10 are reused locally |
| Unneeded permissions? | One removed: access to `nominatim.openstreetmap.org`. Search works without it |
| Remote code, logging, analytics? | None. A test checks for them |
| Untrusted text | Search results are inserted as text, never as HTML |
| Bundled code | Leaflet 1.9.4, unchanged in this work. Its file was not compared with the official release |
| Storage | `chrome.storage.local`. Not synced, not encrypted |

### OpenStreetMap rules

This is the largest open risk for publishing:

- The [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) allows 1 request a second **for all users of an app together**, and requires a Referer or User-Agent that identifies the app.
- The [tile policy](https://operations.osmfoundation.org/policies/tiles/) also requires identification and may block without notice.
- Observed: requests from the popup carry **no Referer and no Origin**, only the browser's normal User-Agent. They succeeded in testing, but they don't meet the rule.
- Rivals' issue trackers show what follows: maps and search that stop with 403 errors.

Users can now change both services in Settings, and failures are explained, but neither solves the rule itself.
