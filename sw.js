// Works without internet. Uses the newest version when online.
const CACHE = 'arpa-5';
const FILES = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png',
  'fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  ...['app', 'audio', 'draw', 'harp', 'i18n', 'listener', 'metronome', 'pitch'].map((f) => `js/${f}.js`)];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('arpa-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => {
      if (r.ok) cache.put(e.request.url.split('?')[0], r.clone());
      return r;
    });
    if (!saved) return fresh;
    fresh.catch(() => {});
    // On a slow connection, do not keep the player waiting.
    return Promise.race([fresh.catch(() => saved), new Promise((ok) => setTimeout(ok, 2000, saved))]);
  })());
});
