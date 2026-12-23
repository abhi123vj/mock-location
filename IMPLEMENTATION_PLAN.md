# Implementation plan

Status on 23 December 2026. Findings are numbered in [TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md).

## P0: reliability, security, correctness

| Change | Value | Risk | Status |
| --- | --- | --- | --- |
| Cover empty, inline, blob and sandboxed frames, and new windows (1, 2) | Closes the main leaks | The script runs in more frames | Done |
| Cover the `<geolocation>` element (3) | Closes a leak most users can't see | The element is new and may change | Done |
| Private settings channel (4, 5, 8) | Pages can't read settings or switch mocking off | Depends on scripts running in manifest order, which Chrome documents | Done |
| Respect browser permission (6) | A refusal is a refusal | **Behaviour change:** sites now ask first | Done |
| Drop late real positions, never fall through (7, 9, 10, 12) | No accidental exposure | A failure looks like "no location" | Done |
| Automated browser tests | Keeps all of this true | Development dependency only | Done |
| **Choose map and search services fit for publishing** | Avoids breaking OpenStreetMap's rules and being blocked | Cost, or a proxy to run | **Needs the owner's decision** |

## P1: essential for users

| Change | Value | Risk | Status |
| --- | --- | --- | --- |
| Honest status for the current tab | Answers "is it working?" | None | Done |
| Saved and recent places | Most requested in rivals' trackers | More data on the device, can be cleared | Done |
| Site rules: own place, real, none, and a default | One place rarely suits every site | A forgotten "real" rule exposes the location, so the badge shows `REAL` | Done |
| Better search: hemisphere letters, reuse, clear errors, changeable services | Fewer failures and requests | None | Done |
| Verification page | Users can check for themselves | Can be misread as an anonymity test, so it states its limits | Done |
| Documentation and store text | Sets the right expectations | None | Done |

## P2: worth doing next

| Change | Value | Notes |
| --- | --- | --- |
| Host the verification page and link it from the popup | Checking without Node.js | Needs a web address |
| Import and export of places and rules | Moving between computers | Small |
| Translations | Reach | Use `chrome.i18n` |
| Run the tests in CI, including the oldest supported Chrome | Catches browser changes early | Small |

## P3: optional

| Feature | Feasible | Assessment |
| --- | --- | --- |
| Altitude, heading, speed | Easy | Useful to developers. Put in Settings if asked for |
| Time zone sync | Partly | Page scripts can be covered, but workers and request timing are hard. A partial change is a stronger sign of tampering than none, and can break calendars. Only as a complete, opt-in feature |
| Route simulation (GPX) | Moderate | A developer tool, better separate |
| Random noise | Easy | Repeated samples average out to the true place unless done carefully. Location Guard's published method is the reference |
| VPN region sync | Moderate | Must send the user's IP address to a lookup service. Conflicts with the privacy promise. Not recommended |
| `chrome.debugger` mode | Moderate | Strong coverage, high trust cost. Not recommended by default |
