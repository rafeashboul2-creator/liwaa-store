'use strict';

const CACHE_NAME = 'liwaa-store-v2.2.2';
const IMG_CACHE_NAME = 'liwaa-store-images-v1';
const MAX_IMG_CACHE_ENTRIES = 180;
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './shared/core.js',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png'
];

async function trimImageCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_IMG_CACHE_ENTRIES) return;
    const excess = keys.slice(0, keys.length - MAX_IMG_CACHE_ENTRIES);
    await Promise.all(excess.map((k) => cache.delete(k)));
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('liwaa-store-v') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin === self.location.origin && url.pathname.includes('/admin')) return;

  // Supabase Storage public product images: cache-first for instant repeat loads (capped)
  if (url.hostname.endsWith('supabase.co')) {
    if (url.pathname.includes('/storage/v1/object/public/product-images/')) {
      event.respondWith(
        caches.open(IMG_CACHE_NAME).then((cache) =>
          cache.match(req).then((cached) => {
            if (cached) return cached;
            return fetch(req).then((res) => {
              if (res && res.ok) {
                event.waitUntil(
                  cache.put(req, res.clone()).then(() => trimImageCache(cache))
                );
              }
              return res;
            });
          })
        )
      );
    }
    return;
  }

  // Navigation requests: network-first with offline index.html fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Static app shell & CDN assets: cache-first with background refresh
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req).then((res) => {
        if (res && res.ok && (url.origin === self.location.origin || url.hostname.includes('jsdelivr.net') || url.hostname.includes('gstatic.com'))) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || networkFetch;
    })
  );
});
