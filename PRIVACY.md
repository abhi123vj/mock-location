# Privacy

Mock Location has no accounts, analytics or servers of its own.

- **Stored on your device:** the chosen place and its accuracy, whether mocking is on, your saved and recent places, your last 10 searches with their results, your site rules, and any map or search service you set. You can clear recent places and searches in Settings.
- **Shared with websites:** while mocking is on, a page that asks for your location gets the place that applies to it, if you allow that site to use your location. Pages that don't ask are not told.
- **Sent to OpenFreeMap:** opening the popup loads map data for the area shown, so OpenFreeMap sees that area and your IP address. See its [privacy policy](https://openfreemap.org/privacy/).
- **Sent to OpenStreetMap:** searching for a place by name sends your search text. Repeating a recent search, or entering coordinates, sends no search. OpenStreetMap also sees your IP address, as any website does. See its [privacy policy](https://osmfoundation.org/wiki/Privacy_Policy). If you set other services in Settings, they receive this instead.
- **Test page:** "Test it" opens a page hosted on GitHub Pages. GitHub sees your IP address, as any website does. The page shows your location only to you and sends it nowhere.
- **Exported files:** exporting saves your places and site rules to a file on your device. Anyone you give it to can read them.

**Your real location:** the extension never stores or sends it.

- While mocking is off, or for sites you set to "Real location", the browser gives the site your real location, if you allow it.
- While mocking is on and you haven't decided about a site yet, the extension has the browser ask you. The browser may start finding your real location at that moment. The extension cancels that as soon as you answer, and never looks at the result.

This is not an anonymity tool. Sites can still estimate where you are from your IP address.

Removing the extension deletes its stored settings.

It runs on all sites because any site can ask for your location.
