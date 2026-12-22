// Keeps the game playable with no signal. Big art files are kept until their version changes; code is refreshed when online.
const ART = 'ashline-art-1', CODE = 'ashline-code-1';
const isArt = (u) => /\/(assets|vendor|css\/fonts)\//.test(u.pathname);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('ashline-') && n !== ART && n !== CODE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (isArt(u)) e.respondWith(caches.open(ART).then(async (c) => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.status === 200) c.put(e.request, r.clone()); return r; }));
  else e.respondWith(caches.open(CODE).then(async (c) => { try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.status === 200) c.put(e.request, r.clone()); return r; } catch (x) { const hit = await c.match(e.request, { ignoreSearch: true }); if (hit) return hit; throw x; } }));
});
