// sw.js — service worker новой онлайн-версии каталога WEDO
const CACHE_NAME = "wedo-cache-v9";
const OFFLINE_URL = "/offline.html";

// Кешируем только статические файлы; HTML всегда берём из сети.
const STATIC_CACHE_URLS = [
  "/offline.html",
  "/manifest.json",
  "/css/favicon.svg",
  "/css/favicon.ico",
  "/css/fonts.css",
  "/css/style.css",
  "/css/ads.css",
  "/css/legal.css",
  "/css/reader.css",
  "/css/tests.css",
  "/css/music.css",
  "/js/main.js",
  "/js/search-data.js",
  "/js/instr-map.js",
  "/js/instr-views.js",
  "/js/ads.js",
  "/js/app-modal.js",
  "/js/media.js",
  "/js/watermark.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(STATIC_CACHE_URLS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.map((n) => (n !== CACHE_NAME ? caches.delete(n) : null))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // API (api/api.php) НИКОГДА не перехватываем и не кешируем:
  // счётчики просмотров и комментарии должны ходить в сеть напрямую.
  if (url.pathname.startsWith("/api/")) return;

  // Не-GET запросы (beacon, POST-формы) тоже пропускаем без изменений.
  if (event.request.method !== "GET") return;

  // HTML — только сеть, при обрыве показываем offline.html
  if (
    event.request.mode === "navigate" ||
    url.pathname.endsWith(".htm") ||
    url.pathname === "/" ||
    url.pathname === "/index.html"
  ) {
    event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_URL)));
    return;
  }

  // Статика — сеть, при ошибке кеш
  if (url.pathname.match(/\.(css|js|png|jpg|jpeg|gif|svg|ico|webp|woff2|json)$/)) {
    if (url.pathname.endsWith("/js/tests-data.js")) return; // 13 МБ не кешируем
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  event.respondWith(fetch(event.request));
});
