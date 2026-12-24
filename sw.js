// Keeps the app working with no internet. The page is fetched fresh when there is a connection;
// everything else comes from the copy saved on the device, which is replaced when VERSION changes.
const VERSION = '8c470d60a3', READER = '983-pay-reader-6990b6a58c', SHELL = '983-pay-' + VERSION;
const FILES = ["./", "engine.js?v=8c470d60a3", "rates.js?v=8c470d60a3", "stubread.js?v=8c470d60a3", "logo.webp", "figtree.woff2", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"], READER_FILES = ["reader/tesseract.min.js", "reader/worker.min.js", "reader/tesseract-core-simd-lstm.wasm.js", "reader/eng.txt"];
const here = f => new URL(f, self.registration.scope).href;

addEventListener('install', e => {
  skipWaiting();
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(here(f), { cache: 'reload' })))));
});
addEventListener('activate', e => e.waitUntil((async () => {
  // Other Local 983 apps share this web address, so touch only this app's own copies.
  for (const k of await caches.keys()) if (k.startsWith('983-pay-') && k !== SHELL && k !== READER) await caches.delete(k);
  await clients.claim();
})()));
// The page asks for this once it is open, so the photo reader is ready without internet too.
addEventListener('message', e => {
  if (e.data === 'save-reader') e.waitUntil(caches.open(READER).then(async c => { for (const f of READER_FILES) if (!await c.match(here(f))) await c.add(here(f)); }).catch(() => {}));
});
addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  if (r.mode === 'navigate') {
    e.respondWith((async () => {
      const saved = await caches.match(here('./'), { cacheName: SHELL }), slow = new Promise(ok => setTimeout(ok, saved ? 3000 : 60000));
      const live = fetch(r, { cache: 'no-cache' }).then(x => x.ok ? x : null).catch(() => null);
      return await Promise.race([live, slow]) || saved || await live || Response.error();
    })());
    return;
  }
  const reader = READER_FILES.some(f => here(f) === u.origin + u.pathname);
  e.respondWith((async () => {
    const hit = await caches.match(r, { cacheName: reader ? READER : SHELL }); if (hit) return hit;
    const x = await fetch(r); if (reader && x.ok) { const copy = x.clone(); e.waitUntil(caches.open(READER).then(c => c.put(here(READER_FILES.find(f => here(f) === u.origin + u.pathname)), copy)).catch(() => {})); } return x;
  })());
});
