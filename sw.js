// Keeps the whole app on the phone so it opens with no signal. deploy.sh stamps the version.
const VERSION = '4d814bfa57', CACHE = 'abdico-' + VERSION;
const FILES = ['./', 'styles.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'vendor/anthropic-sdk.mjs',
  ...['app', 'core', 'rings', 'fx', 'sounds', 'guides', 'talk'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('abdico-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET') return;
  const req = e.request.mode === 'navigate' ? './' : e.request;
  const cached = () => caches.open(CACHE).then(c => c.match(req));
  if (VERSION === 'dev') return e.respondWith(fetch(e.request, { cache: 'no-store' }).catch(cached));
  e.respondWith(cached().then(r => r || fetch(e.request)));
});
