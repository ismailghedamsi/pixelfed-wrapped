/* Pixelfed Wrapped service worker: caches the app shell and the embedded
   snapshot data so the Wrapped works offline after the first load. */
const CACHE = "pixelfed-wrapped-v3";
/* ffmpeg.wasm assets (pinned @ffmpeg packages on jsDelivr) live in their
   own cache so the ~31 MB core is downloaded once and kept across app
   updates, for offline video encoding later. */
const FFMPEG_CACHE = "pixelfed-wrapped-ffmpeg-v1";
const FFMPEG_PREFIX = "https://cdn.jsdelivr.net/npm/@ffmpeg/";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./data.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./ffmpeg-worker/worker.js",
  "./ffmpeg-worker/const.js",
  "./ffmpeg-worker/errors.js",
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
  if (req.url.startsWith(FFMPEG_PREFIX)) {
    // Cache-first for the pinned ffmpeg.wasm packages: downloaded once,
    // then served from this cache (also what makes later encodes offline).
    event.respondWith(
      caches.open(FFMPEG_CACHE).then(async (cache) => {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const resp = await fetch(req);
        try { await cache.put(req, resp.clone()); } catch (e) { /* opaque or partial */ }
        return resp;
      })
    );
    return;
  }
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((resp) => {
        // Runtime-cache same-origin responses (and the top post image is
        // cross-origin; cache a copy when the server allows it).
        const copy = resp.clone();
        caches.open(CACHE).then((cache) => {
          try { cache.put(req, copy); } catch (e) { /* opaque or partial responses */ }
        });
        return resp;
      }).catch(() => {
        if (req.mode === "navigate") return caches.match("./index.html");
        return Response.error();
      });
    })
  );
});
