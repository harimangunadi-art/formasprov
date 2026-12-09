/* FORMASPROV — Service Worker
   - Aset aplikasi: cache-first (buka instan & offline)
   - Font & pustaka CDN: stale-while-revalidate
   - Panggilan API GAS: selalu jaringan (data skor ditangani antrean IndexedDB di app) */
const VERSI = 'fp-v1.5.11';
const ASET = ['./', './index.html', './css/app.css?v=1.5.11', './js/config.js?v=1.5.11', './js/core.js?v=1.5.11', './js/public.js?v=1.5.11',
  './js/officer.js?v=1.5.11', './js/admin.js?v=1.5.11', './js/dokumen.js?v=1.5.11', './js/ai-setup.js?v=1.5.11', './js/tahap2.js?v=1.5.11', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(ASET)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSI && k !== 'fp-cdn').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return; // API: jaringan langsung
  if (/fonts\.(googleapis|gstatic)\.com$|cdn\.jsdelivr\.net$/.test(url.hostname)) {
    e.respondWith(caches.open('fp-cdn').then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin === location.origin) {
    // Navigasi SPA: selalu kembalikan index.html dari cache
    if (req.mode === 'navigate') {
      e.respondWith(caches.match('./index.html').then((r) => r || fetch(req)));
      return;
    }
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => {
      if (res.ok) caches.open(VERSI).then((c) => c.put(req, res.clone()));
      return res;
    })));
  }
});
