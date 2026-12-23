# Chrome Web Store listing

## Short description

Choose the location websites see. Pick a place on a map, search by name, or paste coordinates.

## Full description

Mock Location lets you choose the location websites see. Pick a place, and sites you allow to use your location get that place instead of the real one.

CHOOSE A PLACE
• Click the map or drag the pin
• Search for a city, country or address
• Paste coordinates
• Save places by name and switch between them
• Export places and site rules to share or move them
• Set the accuracy

DECIDE SITE BY SITE
• Give a site its own place
• Let a site have your real location
• Give a site no location at all

KNOW WHAT IS HAPPENING
The popup tells you what the current tab really gets, including when the browser is blocking the site or the tab needs a reload. A test page shows what a site receives. Sites still need your permission, just as they do without the extension.

PRIVATE
No account, no analytics, no ads. Your places and settings stay on your device. The map comes from OpenFreeMap, which receives the map area you view. Place search uses OpenStreetMap, which receives your searches. Open source.

WHAT IT DOESN'T DO
• It doesn't hide or change your IP address. Sites can still estimate where you are from it. Changing it takes a VPN.
• It doesn't change your time zone or language.
• It doesn't make you anonymous. A site can detect that the location comes from an extension.
• It doesn't work on browser pages or on Google and YouTube sign-in pages.

After installing, reload the tabs you already had open.

Some services don't allow changing your location. Check their terms.

## Privacy tab

**Single purpose:** Lets the user choose the location that websites receive from the browser.

**Permission justifications**
- `storage`: keeps the user's places, site rules and settings on the device.
- Access to all sites (content scripts): any site can request the user's location, so the script that answers must be present on every page before the page's own scripts run. It does not read or collect page content.

**Remote code:** none.

**Data use:** place names the user searches for are sent to the search service to return results. Map images are requested for the area shown. Nothing is sent to the developer. Check these answers against the dashboard's current questions when submitting.

## Screenshots

`docs/popup-light.png`, `docs/popup-dark.png`, `docs/settings.png` and `docs/verify.png` are taken from the running extension by `npm run screenshots`. The store asks for 1280×800 or 640×400: the last two are 1280×800, and the popup pictures must be placed on a background of that size.
