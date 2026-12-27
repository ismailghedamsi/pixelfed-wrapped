/* Pixelfed Wrapped service worker: caches the app shell and the embedded
   snapshot data so the Wrapped works offline after the first load.
   Forced takeover on every version bump: install skips waiting, and
   activate deletes EVERY cache that is not this build's, then claims
   clients, so an old build's files can never be served mixed with a
   new build's. Asset URLs carry the build version as a query and cache
   lookups match the full URL (query included), so versions never
   cross-pair from cache either. Keep APP_VERSION in step with
   BUILD_VERSION in app.js. */
const APP_VERSION = "9";
const CACHE = `pixelfed-wrapped-v${APP_VERSION}`;
/* The ffmpeg.wasm core files (ffmpeg-core/, about 31 MB) live in their
   own cache. They are vendored into the app and served same-origin;
   nothing is fetched from a CDN. They are runtime-cached on first use
   rather than precached, so installing the app does not download
   31 MB up front; after the first video encode they are served from
   this cache, which also makes later encodes work offline. Bump this
   cache's version when the vendored core files change. */
const FFMPEG_CACHE = "pixelfed-wrapped-ffmpeg-v3";
const V = `?v=${APP_VERSION}`;
const SHELL = [
  // The HTML shell is precached under its VERSIONED URL too: on an
  // upgrade, an outgoing worker or cache that still answers for the
  // unversioned path can only be bypassed with a URL it has never
  // seen. Navigations are served this entry by the fetch handler.
  `./index.html${V}`,
  `./styles.css${V}`,
  `./app.js${V}`,
  `./data.js${V}`,
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./assets/top/708992975020311998.jpg",
  "./assets/top/867742300723702430.webp",
  "./assets/top/1027026256174998472.jpg",
  "./assets/top/1039722695987540954.jpg",
  `./ffmpeg-worker/worker.js${V}`,
  `./ffmpeg-worker/const.js${V}`,
  `./ffmpeg-worker/errors.js${V}`,
  `./ffmpeg/index.js${V}`,
  `./ffmpeg/classes.js${V}`,
  `./ffmpeg/const.js${V}`,
  `./ffmpeg/errors.js${V}`,
  `./ffmpeg/types.js${V}`,
  `./ffmpeg/utils.js${V}`,
  `./ffmpeg/worker.js${V}`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== FFMPEG_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.includes("/ffmpeg-core/")) {
    // Cache-first for the vendored encoder core: fetched once from this
    // same origin, then served from the ffmpeg cache (offline encodes).
    // Matched with its version query, so a new core never pairs with an
    // old build.
    event.respondWith(
      caches.open(FFMPEG_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const resp = await fetch(req);
        try { await cache.put(req, resp.clone()); } catch (e) { /* opaque or partial */ }
        return resp;
      })
    );
    return;
  }
  if (req.mode === "navigate") {
    // Navigations always get THIS build's precached shell, never a
    // runtime-cached page: an older page still open while this worker
    // activates must not be able to park its own HTML in this cache.
    event.respondWith(
      caches.match(`./index.html${V}`).then((hit) => hit || fetch(req).catch(() => caches.match(`./index.html${V}`)))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((resp) => {
        // Runtime-cache ONLY cross-origin responses (the top post
        // image) and this build's own versioned assets. A same-origin
        // response without this build's version query is never stored:
        // it may be an older build's file requested by a stale page,
        // and letting it into this cache is how generations mix.
        const versioned = url.search.includes(`v=${APP_VERSION}`);
        if (url.origin !== self.location.origin || versioned) {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => {
            try { cache.put(req, copy); } catch (e) { /* opaque or partial responses */ }
          });
        }
        return resp;
      }).catch(() => Response.error());
    })
  );
});
