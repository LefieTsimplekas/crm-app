const scope = new URL(self.registration.scope);
const previousCache = 'leads-crm-react-v1:' + scope.pathname;

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => {
  event.waitUntil(
    self.clients.claim().then(() => caches.delete(previousCache)).then(() => self.registration.unregister()),
  );
});
