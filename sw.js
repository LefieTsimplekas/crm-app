// Η εφεδρική έκδοση HTML αποθηκεύει μόνο πόρους μέσα στο δικό της scope.
const scope = new URL(self.registration.scope);
const cacheName = 'leads-crm-html-v2:' + scope.pathname;
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      try {
        const response = await fetch(request);
        if (response.ok && !response.redirected) await cache.put(request, response.clone()).catch(() => undefined);
        return response;
      } catch {
        return (await cache.match(request)) ?? Response.error();
      }
    }),
  );
});
