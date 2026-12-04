const cacheName = 'conferencia-v7';
const home = new URL('./', self.registration.scope).href;
const files = ['./logo-sao-joao.png','./foto.js', './app.js', './products.js', './manifest.webmanifest', './icon192.png', './icon512.png'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const page = await fetch(home, {cache: 'reload'});
    if (!page.ok) throw new Error('Página indisponível');
    await cache.put(home, new Response(await page.text(), {headers: {'Content-Type': 'text/html; charset=utf-8'}}));
    await cache.addAll(files);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all(['conferencia-v1', 'conferencia-v2','conferencia-v3','conferencia-v4','conferencia-v5','conferencia-v6'].map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(request.mode === 'navigate' ? home : request) || fetch(request);
  })());
});
