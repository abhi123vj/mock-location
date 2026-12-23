# Product audit

Audited: version 1.0.0 (commit `4c3bf1b`), 23 December 2026. Line numbers refer to that commit. Engineering findings are in [TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md).

## Summary

Version 1.0.0 was small, dependency-light and honest in its documentation, but it was not reliable enough to publish. It leaked the real location through common kinds of frames, any page could switch it off, and it told sites that permission was granted when the user had refused it. It also lacked the features people expect first: saved places and site rules.

## What existed

| Feature | State in 1.0.0 |
| --- | --- |
| On/off switch, map, draggable pin, coordinates, accuracy | Worked |
| Place search | Worked. Submitted searches only, as the provider's rules require |
| Mocking of ordinary pages, live updates to open pages | Worked |
| Toolbar badge, keyboard shortcut (`Alt+Shift+L`), store package script | Badge worked. Shortcut and package read, not exercised |
| Mocking in frames | **Leaked** in five of six cases tested |
| Permission handling | **Overrode** the user's refusal |
| Status | Said "Websites see the pinned location" without checking (`popup.js:18-20`) |
| Saved and recent places, site rules, verification, tests | Missing |

## UX problems

1. The popup claimed success on tabs where the extension wasn't running, such as tabs opened before installation, browser pages and sign-in pages.
2. There was no name for the chosen place, only numbers.
3. There was no way back to an earlier place, and no way to treat one site differently.
4. Search failures all gave the same message, and map failures gave none.
5. Coordinates with hemisphere letters (`33.86 S`) went to the search provider.

## Competitors

What was read is stated for each. Store ratings and reviews come from search results, not from the store pages themselves.

| | Mock Location 1.1.0 | GeoSpoof | Location Guard | Location Guard (V3) | Spoof Geolocation |
| --- | --- | --- | --- | --- | --- |
| Checked | Tested | Source `4aa8185`, README | Source, issues | Source `c5addbb`, issues | Listing summary only |
| Manifest | V3 | V3 | V2, last commit 2022 | V3 | Not checked |
| Required permissions besides page access | `storage` | `storage`, `privacy`, `proxy`, `scripting`, `alarms`, `idle`, and in Chromium `debugger`, `declarativeNetRequestWithHostAccess` | `storage` | `storage` | Not checked |
| Site rules | Yes | Yes | Yes (levels) | Yes (levels) | Not checked |
| Time zone, language, WebRTC | No | Yes | No | No | Not checked |
| Noise added to the real location | No | Yes | Yes | Yes | Yes, per a review |
| Scripts in `about:`/`srcdoc` frames | Yes | Patches frames on insertion | No | Yes | A review reports a leak through sandboxed frames |
| Sends browsing data to a third party | No | No, per its README | None found | **Yes**, see below | Not checked |

**GeoSpoof** is the strongest rival: actively developed, on several browsers, and broad. Its breadth is also its cost: more permissions, much more code, and changes to `Date`, `Intl`, workers and frames that can break sites. Its tracker includes a reported start-up race that exposes the time zone, and a report that wrapping `Worker` breaks sites.

**Location Guard** is the best-known name, but is unmaintained. Its tracker is full of map 403 errors, broken search and requests for a Manifest V3 version.

**Location Guard (V3)** posts the address of every page that finishes loading, with the referring address and a persistent user ID, to `analytics.editcookie.com` (`js/background/statistics.js`, `reportAction`). The code has no setting or consent check. Its trackers also show map 403 errors, failing search and a request for saved locations.

### What users complain about

From issue trackers and store reviews that search returned:

- "Still detects my original location." Causes include IP-based location, remembered places, uncovered frames and tabs that need a reload.
- Maps and search stop working, because OpenStreetMap refuses the requests.
- The extension stopped working after a browser update.
- Requests for saved places and allow-lists.

Searches returned no Reddit threads, so Reddit opinion is not represented.

## Where Mock Location can stand out

1. **It tells the truth.** The popup reports what the current tab really gets, and why.
2. **It fails safely.** If settings are unknown or damaged, sites get nothing, not the real location.
3. **It covers paths others may miss,** including Chromium's new `<geolocation>` element. No reference to that element was looked for in rivals, so this is not a claim about them.
4. **It asks for little.** One API permission, no tracking, and code small enough to read in one sitting.

It should not compete on the number of signals changed. That is GeoSpoof's ground, and partial time zone changes are easier to detect than none.

## Short description

Kept as given: "Choose the location websites see. Pick a place on a map, search by name, or paste coordinates." It is 93 characters, under the store's limit of 132, and says what the product does. The manifest had a shorter text and now uses this one.
