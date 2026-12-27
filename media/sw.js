'use strict';
// Affiche une page d'aide quand le PC ne répond pas, au lieu de laisser l'écran de démarrage figé.
const CACHE = 'idecast-1', PAGE = '/idecast/offline.html';
addEventListener('install', (e) => { skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.add(new Request(PAGE, { cache: 'reload' })))); });
addEventListener('activate', (e) => e.waitUntil(clients.claim()));
addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(8000) });
      if (r.status < 500) return r;
    } catch {}
    return (await caches.match(PAGE)) || Response.error();
  })());
});
