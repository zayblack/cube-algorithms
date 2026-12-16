/**
 * Service Worker — caches the single HTML file for offline use.
 * Version bump this when you rebuild to force update.
 */
const CACHE_NAME = 'cube-algs-v6';
const ASSETS = [
  './rubiks-cube.html',
  './manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Only handle GET requests for our assets
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Don't intercept cross-origin
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      // Cache-first for our assets
      if (cached) return cached;
      // Network fallback (shouldn't happen for our assets)
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});