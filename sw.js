const scope = new URL(self.registration.scope);
const cachePrefix = 'pukkimon-offline:';
const cacheName = cachePrefix + 'v10';
const legacyCache = 'pukkimon-offline-v1';
const indexUrl = new URL('index.html', scope).href;
const assets = new Set([
  indexUrl,
  new URL('party.js', scope).href,
  new URL('type-chart.js', scope).href,
  new URL('calc-engine.js', scope).href,
  new URL('calc-names.js', scope).href,
  new URL('battle.js', scope).href,
  new URL('manifest.webmanifest', scope).href,
  new URL('icon-192.png', scope).href,
  new URL('icon-512.png', scope).href,
]);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets])));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key =>
      key !== cacheName && (key.startsWith(cachePrefix) || key === legacyCache)
    ).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isAppPage = request.mode === 'navigate' &&
    url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === new URL(indexUrl).pathname);
  if (!isAppPage && !assets.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = isAppPage ? indexUrl : url.href;
    try {
      const response = await fetch(request, {cache:'no-cache'});
      if (!response.ok) return (await cache.match(key)) || response;
      try {
        await cache.put(key, response.clone());
      } catch {
        // The current page still works when the browser cannot save the cache.
      }
      return response;
    } catch {
      return (await cache.match(key)) || Response.error();
    }
  })());
});
