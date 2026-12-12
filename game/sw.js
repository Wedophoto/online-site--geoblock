// Service Worker: кеширование для автономной работы после первой загрузки
const VERSION = 'vedo-v8';
const CORE = [
  './', './index.html', './css/style.css', './manifest.webmanifest',
  './js/lib/three.module.js', './js/lib/utils/BufferGeometryUtils.js', './js/lib/environments/RoomEnvironment.js',
  './js/game/main.js', './js/game/engine.js', './js/game/world.js', './js/game/decor.js',
  './js/game/objects.js', './js/game/player.js', './js/game/materials.js', './js/game/themes.js',
  './js/game/effects.js',
  './js/game/ui.js', './js/game/audio.js', './js/game/input.js', './js/game/storage.js',
  './js/game/config.js', './js/game/progress.js', './js/game/hunter.js', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  const isLib = url.pathname.includes('/js/lib/');
  e.respondWith(
    caches.match(e.request).then((cached) => {
      const fetchP = fetch(e.request).then((resp) => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(VERSION).then((c) => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
      // библиотеки — сразу из кеша (они стабильны), игра — сеть с обновлением
      return isLib && cached ? cached : fetchP;
    })
  );
});
