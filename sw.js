/* The app opens from the phone's own copy, so it starts at once and works without internet.
   Every release has its own complete copy (all files or none), so two versions never mix.
   On opening, the browser checks this file; a new VERSION downloads in the background and the
   page then reloads itself once. Raise VERSION on every release. */
const VERSION = 'kadam-v1.4.0';
const FILES = ['./', 'index.html', 'css/style.css', 'js/data.js', 'js/plan.js', 'js/app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/baloo-2-latin-wght-normal.woff2', 'fonts/baloo-2-devanagari-wght-normal.woff2', 'fonts/mukta-latin-400-normal.woff2', 'fonts/mukta-latin-600-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('kadam-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
