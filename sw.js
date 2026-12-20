// Offline support: app files network-first (so updates arrive), Firebase library cache-first.
const CACHE = 'bdf-v56';
const AI_CACHE = 'bdf-ai-1';   // AI model for removing photo backgrounds (~55 MB): kept across app updates
const FILES = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './fonts/nastaliq-400.woff2', './fonts/nastaliq-700.woff2', './fonts/serif-700.woff2', './icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== AI_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Firebase library files are versioned: keep them, so the app also starts offline.
  if (url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // AI background removal: library + model files are versioned, keep them after the first download.
  if ((url.origin === 'https://cdn.jsdelivr.net' && url.pathname.startsWith('/npm/@imgly/')) || url.origin === 'https://staticimgly.com') {
    e.respondWith(
      caches.open(AI_CACHE).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && res.ok) c.put(req, res.clone());
        return res;
      })))
    );
    return;
  }

  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })   // always ask the server for the newest version (no stale 10-minute copy)
      .then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
