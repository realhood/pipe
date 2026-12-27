// Lets the page open without internet. With internet, everything comes fresh from the site, so nobody
// gets stuck on an old version. The saved copy is only used when the site cannot be reached.

importScripts('offline-files.js'); // sets self.OFFLINE = { version, files }

const CACHE = `pipe-${self.OFFLINE.version}`;
const PATIENCE = 3000; // milliseconds to wait for a slow connection

addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(self.OFFLINE.files.map(file => new Request(file, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith('pipe-') && name !== CACHE);
    await Promise.all(old.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function answer(request) {
  const fresh = fetch(request);
  fresh.catch(() => {}); // handled below, but only after the saved copy is found
  const saved = await caches.match(request, { cacheName: CACHE, ignoreSearch: true });
  if (!saved) return fresh;
  const tooSlow = new Promise(resolve => setTimeout(resolve, PATIENCE));
  const response = await Promise.race([fresh, tooSlow]).catch(() => undefined);
  return response && response.status < 500 ? response : saved;
}

addEventListener('fetch', event => {
  const { request } = event;
  if (request.method === 'GET' && new URL(request.url).origin === location.origin) event.respondWith(answer(request));
});
