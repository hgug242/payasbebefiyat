// payasbebefiyat — uygulama olarak kurulabilmesi için basit servis çalışanı.
// Veriler her zaman sunucudan gelir; internet/sunucu yoksa son açılan ekran gösterilir.
const ONBELLEK = 'pbf-v1';
const KABUK = ['/', '/app.css', '/app.js', '/manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(ONBELLEK).then((c) => c.addAll(KABUK)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== ONBELLEK).map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => { const kopya = r.clone(); caches.open(ONBELLEK).then((c) => c.put(e.request, kopya)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/')))
  );
});
