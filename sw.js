// 花之密语 · 玫瑰金韦特塔罗 Service Worker (PWA 离线缓存)
const CACHE_NAME = 'rose-gold-tarot-v4.3';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css?v=4.3',
  './js/tarot-data.js?v=4.3',
  './js/master-ai.js?v=4.3',
  './js/app.js?v=4.3',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 不缓存外部 AI API 请求
  if (url.origin !== self.location.origin) return;

  // 对牌面图片采用 Cache-First（加载过一次以后断网秒开）
  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req).then(resp => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy));
          }
          return resp;
        });
      })
    );
    return;
  }

  // 对 HTML/CSS/JS 采用 Network-First，断网时回退缓存
  event.respondWith(
    fetch(req).then(resp => {
      if (resp && resp.status === 200) {
        const copy = resp.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copy));
      }
      return resp;
    }).catch(() => caches.match(req))
  );
});
