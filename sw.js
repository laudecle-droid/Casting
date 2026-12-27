// Garde une copie du site pour qu'il s'ouvre vite, même avec peu de réseau.
// Les données (candidatures, messages, scénario) ne sont jamais mises en cache.
const NOM = 'casting-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== NOM) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NOM);
    try {
      const r = await fetch(e.request, { cache: 'no-cache' });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const r = await c.match(e.request, { ignoreSearch: true });
      if (r) return r; throw err;
    }
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const [f] = await self.clients.matchAll({ type: 'window' });
    return f ? f.focus() : self.clients.openWindow('./');
  })());
});
