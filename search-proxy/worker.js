// Cloudflare Worker between the extension and LocationIQ. It keeps the key out of
// the extension, and answers like Nominatim, which is what the extension expects.
// It stores and logs nothing. See README.md.
const UPSTREAM = 'https://us1.locationiq.com/v1/search';
const CORS = { 'access-control-allow-origin': '*' };
const fail = (status) => Response.json({ error: status }, { status, headers: CORS });

export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    if (request.method !== 'GET') return fail(405);
    if (pathname !== '/search') return fail(404);
    const q = (searchParams.get('q') || '').trim();
    if (!q || q.length > 200) return fail(400);
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') || '' });
    if (!success) return fail(429);

    const url = new URL(UPSTREAM);
    url.search = new URLSearchParams({ key: env.LOCATIONIQ_KEY, q, format: 'json' });
    let found;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.status === 404) return Response.json([], { headers: CORS }); // their way of saying "no places"
      if (!res.ok) return fail(res.status === 429 ? 429 : 502);
      found = await res.json();
    } catch { return fail(502); }
    if (!Array.isArray(found)) return fail(502);
    return Response.json(found.slice(0, 5).map(({ display_name, lat, lon }) => ({ display_name, lat, lon })), { headers: CORS });
  },
};
