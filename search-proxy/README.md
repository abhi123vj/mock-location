# Search proxy

Lets the extension use [LocationIQ](https://locationiq.com) for search without putting the key in the extension. It is not deployed, and the extension doesn't use it yet.

## Deploy

1. Create a LocationIQ account and copy an access token.
2. In this folder, with a Cloudflare account:

   ```sh
   npx wrangler login
   npx wrangler secret put LOCATIONIQ_KEY
   npx wrangler deploy
   ```

3. Open `https://<the address it prints>/search?q=Lisbon`. It should list places.
4. To try it before changing anything, put that address, ending in `/search`, in the extension's Settings under **Search**.

## Switch the extension to it

1. Change `SERVERS.search` in `extension/settings.js` to the address.
2. The free plan [requires a prominent link](https://locationiq.com/pricing) reading "Search by LocationIQ.com" in the extension. Add it to the settings page and to the message under search results in `extension/popup.js`, and keep the OpenStreetMap credit.
3. The free plan allows keeping results for 48 hours. The extension keeps the last 10 searches until they are replaced or cleared, so add an expiry or use a paid plan.
4. In `PRIVACY.md`, remove "or servers of its own", and replace the OpenStreetMap search entry with: "**Sent to our search server:** searching for a place by name sends your search text to a server run by this project on Cloudflare. It passes the text, without your IP address, to LocationIQ, and stores nothing." Update `STORE.md`, the README and the settings page to match.

## Limits

The free plan allowed 2 searches a second and 5,000 a day for all users together when checked in December 2026. The proxy also limits each IP address; see `wrangler.toml`.
