// Спершу мережа, а без неї остання збережена копія: стіл відкривається й офлайн.
const CACHE = 'voltyk-13';
const SHELL = ['/', '/css/app.css', '/vendor/three.min.js', '/manifest.webmanifest', '/icons/icon.svg', ...['cloud', 'main', 'cpp', 'sim', 'examples', 'models', 'info', 'guide', 'case', 'shop', 'phone', 'app'].map(f => `/js/${f}.js`), ...['onest', 'jetbrains-mono'].flatMap(f => ['cyrillic', 'latin'].map(s => `/fonts/${f}-${s}-wght-normal.woff2`))];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then(k => k.put(key, c))); } return r; }).catch(async () => (await caches.match(key)) || Response.error()));
});
