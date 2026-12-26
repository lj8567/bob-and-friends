'use strict';

const CACHE_NAME = 'baf-v10.12';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // 'reload' skips the browser's own 10-minute copy, so a new release never saves an old page
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.has('fresh')) return;   // "Reset Game" wants the real thing, not the saved copy

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => {
          if (req.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return undefined;
        });
    })
  );
});

// Notifications (see src/push.js and supabase/push.sql). Newer iPhones show them without asking this.
// One has to be shown every time, whatever turns up, or the phone stops letting them through.
self.addEventListener('push', (event) => {
  let n = {};
  try { n = event.data.json().notification || {}; } catch (e) {}
  event.waitUntil(self.registration.showNotification(n.title || 'Bob and Friends', {
    body: n.body || 'Fancy a climb?',
    tag: n.tag || 'bob',
    icon: './icon-192.png',
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((open) => (open.length ? open[0].focus() : self.clients.openWindow('./')))
  );
});
