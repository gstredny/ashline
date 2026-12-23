// Keeps the whole game on the phone. It always opens from that copy, signal or not, and a new version replaces it only once
// every file has arrived and been checked. The list below is written by tools/offline.mjs.
const FILES = {"assets/app/hero.jpg":"916730f2649e8648","assets/app/icon-180.png":"5e34335f65cc6561","assets/app/icon-192.png":"1bffafb46894ba7c","assets/app/icon-512.png":"1c961deb77dc6c8d","assets/army.bin":"f4f5ba0158529186","assets/audio/audio.bin":"05f8645b914c5a82","assets/audio/audio.json":"354126c223fcbc91","assets/audio/battle.mp3":"b204b4c3b10368d5","assets/audio/menu.mp3":"3eaa732e5e12e560","assets/field.bin":"ff52beaf60939c43","assets/ground-ash.bin":"c647b699af91622c","assets/ground-desert.bin":"a49d8a6838fa88d7","assets/ground-dusk.bin":"57dbdf1f7ffc7f15","assets/ground-fields.bin":"44dc1a9e5d105676","assets/ground-highland.bin":"e0767dec3a6b268e","assets/ground-night.bin":"21b7dea4d8d92483","assets/ground-river.bin":"4bec8319752d40c4","assets/ground-snow.bin":"68ce09d85afa4a35","assets/icons/atgun.webp":"0cba2cdbc1465f1d","assets/icons/barricade.webp":"5e8455727b31632d","assets/icons/boar.webp":"8cd29739685e50a0","assets/icons/breaker.webp":"af2c34049e70ffb4","assets/icons/colossus.webp":"d80efdbc68f5aec9","assets/icons/command.webp":"c0245b6fa898a46b","assets/icons/conscript.webp":"cd94de608639c3ac","assets/icons/depot.webp":"cb6af78e5fa91504","assets/icons/falcon.webp":"16444eb5e4bd255d","assets/icons/flak.webp":"bffb17e544e20fae","assets/icons/goliath.webp":"994e0a4d1d71c7c1","assets/icons/hailstorm.webp":"56db4cf8dff0e551","assets/icons/heavy.webp":"5d5006b402a3fb50","assets/icons/heli.webp":"ab9965c45fe68966","assets/icons/howitzer.webp":"c86661c5cb0372b4","assets/icons/jackal.webp":"9cf0acc163a0c045","assets/icons/lynx.webp":"f3bbd04f3342caa1","assets/icons/mammoth.webp":"2c2afe1b53115da0","assets/icons/mgnest.webp":"cb7dcde8c1239a54","assets/icons/mine.webp":"975ee8a4bf4a1492","assets/icons/raider.webp":"0281757d291a9904","assets/icons/rail.webp":"8279f31b78c7c328","assets/icons/rifle.webp":"6599077763c506d0","assets/icons/rocket.webp":"1c489ff919d44c43","assets/icons/sam.webp":"b30605542c69bc46","assets/icons/truck.webp":"f3c372b9a2ef8d5d","assets/icons/vulture.webp":"858e7a6d7cbce8b0","assets/icons/warden.webp":"7ef5564b8264967c","assets/icons/wasp.webp":"64651f671ba8947f","css/ashline.css":"70e36057ae453687","css/fonts/saira-semi-condensed-latin-400-normal.woff2":"21ada56c67914a40","css/fonts/saira-semi-condensed-latin-600-normal.woff2":"2c55a397b6bf357e","css/fonts/saira-semi-condensed-latin-700-normal.woff2":"0a9365135efb8da7","css/fonts/saira-stencil-one-latin-400-normal.woff2":"cd6d5dfdb8600750","index.html":"2a52dc9a42cf6a99","manifest.webmanifest":"35bd0178ddfcf857","src/audio.js":"934102b01758187d","src/main.js":"000e600c04489b58","src/render/army.js":"597ae9f354da31d4","src/render/assets.js":"497d0e03fa430d87","src/render/effects.js":"57ca9647a87cbe07","src/render/ground.js":"af0da63cf942b73f","src/render/view.js":"af3aa9b28c9c4a87","src/save.js":"cb1afbc5173f672d","src/sim/data.js":"f44b1f810f5ea7b7","src/sim/missions.js":"39463d77ab593e21","src/sim/sim.js":"50a520ac55f05386","src/sim/terrain.js":"e16ad9d0f48c9423","src/ui/battle.js":"5fe7be281a7b1882","src/ui/icons.js":"333260ce5e78c3dc","src/ui/menu.js":"b309ba29e3842812","vendor/three.core.js":"d1b3990884238677","vendor/three.module.js":"39285d39d35cc220"};
const STORE = 'ashline-files', BASE = new URL('./', location).pathname, key = (f) => `${BASE}${f}?v=${FILES[f]}`;

/** Downloads one file, and keeps it only if it is exactly the one this version was made with. */
async function fetchInto(c, f) {
  const r = await fetch(BASE + f, { cache: 'no-cache' }); if (r.status !== 200) throw new Error(`${f}: ${r.status}`);
  const b = await r.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((v) => v.toString(16).padStart(2, '0')).join('').slice(0, 16); if (h !== FILES[f]) throw new Error(`${f} belongs to another version`);
  await c.put(key(f), new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
}
/** Files already here, from an earlier version or a download that was cut off, are not fetched again. */
async function fill() {
  const c = await caches.open(STORE), have = new Set((await c.keys()).map((q) => { const u = new URL(q.url); return u.pathname + u.search; })), todo = Object.keys(FILES).filter((f) => !have.has(key(f)));
  await Promise.all([1, 2, 3, 4].map(async () => { for (let f; (f = todo.shift());) await fetchInto(c, f); }));
}
async function tidy() {
  const c = await caches.open(STORE), keep = new Set(Object.keys(FILES).map(key)); for (const q of await c.keys()) { const u = new URL(q.url); if (!keep.has(u.pathname + u.search)) await c.delete(q); }
  for (const n of await caches.keys()) if (n.startsWith('ashline-') && n !== STORE) await caches.delete(n);
}
self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil(tidy().then(() => self.clients.claim())));
self.addEventListener('message', (e) => { if (e.data === 'use') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  const f = decodeURIComponent(u.pathname.slice(BASE.length)) || 'index.html'; if (!Object.hasOwn(FILES, f)) return;
  e.respondWith(caches.open(STORE).then(async (c) => (await c.match(key(f))) || fetch(e.request)));
});
