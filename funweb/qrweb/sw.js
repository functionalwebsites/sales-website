// The package step supplies a content hash and a list of local files.
const cacheName = 'qrweb-VERSION';
const files = ASSETS;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    for (const name of keys) {
      if (name.startsWith('qrweb-') && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
// A registration can outlive its cached files. Check the copy this worker
// actually serves, including the scripts needed to scan and decode a link.
self.addEventListener('message', event => {
  if (!['check-reader', 'check-scanner'].includes(event.data) || !event.ports[0]) return;
  event.waitUntil((async () => {
    const port = event.ports[0];
    try {
      const cache = await caches.open(cacheName);
      const saved = new Set((await cache.keys()).map(request => request.url));
      const missing = files.filter(file => !saved.has(new URL(file, self.registration.scope).href));
      if (missing.length) await cache.addAll(missing);
      port.postMessage(true);
    } catch {
      port.postMessage(false);
    }
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const key = path.replace(/(^|\/)index\.html$/, '$1') || './';
  if (files.includes(key)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(key)) || fetch(event.request)));
  }
});
