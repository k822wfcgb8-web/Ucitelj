// sw.js: keeps an offline copy of the app so reviews work without internet.
// It lives at /Ucitelj/sw.js, so it only ever handles Učitelj's own pages.
// The copy is named after the app version: raising the version in js/version.js
// makes every device fetch a fresh copy.
importScripts('js/version.js');

var CACHE = 'ucitelj-' + APP_VERSION;
var FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/version.js',
  'js/store.js',
  'js/speak.js',
  'js/listen.js',
  'js/fsrs.js',
  'js/marking.js',
  'js/topics.js',
  'js/verbs.js',
  'js/cards.js',
  'js/sync.js',
  'js/library.js',
  'js/claude.js',
  'js/tutor.js',
  'js/lesson.js',
  'js/review.js',
  'js/progress.js',
  'js/app.js',
  'decks/sample.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

// Remove older Učitelj copies only. The site is shared with another app, so leave its caches alone.
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('ucitelj-') === 0 && k !== CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Our own files: from the offline copy first, then the network.
// Anything else (GitHub, Claude) goes straight to the network.
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate' && url.pathname.slice(-11) !== 'checks.html') {
    event.respondWith(
      caches.match('index.html', { cacheName: CACHE }).then(function (hit) {
        return hit || fetch(req);
      })
    );
    return;
  }
  event.respondWith(
    caches.match(req, { cacheName: CACHE, ignoreSearch: true }).then(function (hit) {
      return hit || fetch(req);
    })
  );
});
