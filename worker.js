// Cloudflare Worker for careers.sskzmoba.org (Dec 2026).
//
// Every page and file is served as a static file, as before. The only
// addition is /api/read: the list of open posts, which the backend (Google
// Apps Script) takes about 2 seconds to send. Cloudflare keeps a copy and
// sends it in a fraction of a second; the copy is refreshed in the
// background once it is more than FRESH_SECONDS old. If the backend is
// down, the last good copy is sent for up to a day.
//
// Only public data passes through here (the same list anyone can read on
// the bulletin). Nothing is stored except that list. Sharing, reports,
// feedback and Mentors still go straight to the backend.
//
// Taking a post down urgently: after hiding it in the backend, purge
// https://careers.sskzmoba.org/api/read in Cloudflare (Caching >
// Configuration > Purge by URL), or it can show for about 2 more minutes
// (up to a day if the backend is failing). See the operations manual.
//
// To switch it off: set EDGE_READ_URL to '' in assets/js/config.js (the
// site then asks the backend directly), or remove "main" from wrangler.jsonc.

// The backend address is BACKEND_URL in wrangler.jsonc ("vars"). It must
// match API_URL in assets/js/config.js: change both together.
const FRESH_SECONDS = 120;        // older than this: send it, and refresh in the background
const KEEP_SECONDS = 86400;       // the copy is kept at most a day
const inflight = {};              // one refresh at a time per Cloudflare server

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/read') return env.ASSETS.fetch(request);
    if (request.method !== 'GET' && request.method !== 'HEAD') return json('{"success":false,"message":"Method not allowed"}', 405, 'none');

    const cache = caches.default;
    const key = new Request(url.origin + '/api/read');   // query strings ignored, so the cache cannot be filled with variants
    const hit = await cache.match(key);
    if (hit) {
      const age = (Date.now() - Number(hit.headers.get('x-fetched-at') || 0)) / 1000;
      if (age > FRESH_SECONDS) ctx.waitUntil(refresh(env, key, cache).catch(() => {}));
      return json(await hit.text(), 200, age > FRESH_SECONDS ? 'stale' : 'hit');
    }
    try {
      return json(await refresh(env, key, cache), 200, 'miss');
    } catch (e) {
      return json('{"success":false,"message":"The posts could not be loaded. Please try again."}', 502, 'error');
    }
  }
};

function refresh(env, key, cache) {
  if (!inflight.read) {
    inflight.read = (async () => {
      const r = await fetch(env.BACKEND_URL + '?action=read', { redirect: 'follow' });
      const text = await r.text();
      let ok = false;
      try { ok = JSON.parse(text).success === true; } catch (e) { ok = false; }
      if (!r.ok || !ok) throw new Error('backend answered ' + r.status);
      await cache.put(key, new Response(text, { headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=' + KEEP_SECONDS,
        'x-fetched-at': String(Date.now())
      } }));
      return text;
    })().finally(() => { delete inflight.read; });
  }
  return inflight.read;
}

function json(body, status, state) {
  return new Response(body, { status, headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',            // the phone keeps its own copy (see loadPosts in common.js)
    'x-content-type-options': 'nosniff',
    'x-edge-copy': state
  } });
}
