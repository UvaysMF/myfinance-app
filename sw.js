const CACHE_PREFIX = 'myfinance-pwa-';
const CACHE_VERSION = '6.0.3';
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
const BASE_PATH = '/myfinance-app/';

const REQUIRED_FILES = [
  `${BASE_PATH}index.html`,
  `${BASE_PATH}manifest.json`,
  `${BASE_PATH}icon.svg`
];

const OPTIONAL_FILES = [
  `${BASE_PATH}icons/icon-192.png`,
  `${BASE_PATH}icons/icon-512.png`,
  `${BASE_PATH}icons/icon-512-maskable.png`,
  `${BASE_PATH}icons/icon-180.png`
];

function isWithinBasePath(pathname) {
  return pathname === BASE_PATH || pathname.startsWith(BASE_PATH);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    let cacheCreated = false;
    try {
      const cache = await caches.open(CACHE_NAME);
      cacheCreated = true;

      const requiredEntries = await Promise.all(
        REQUIRED_FILES.map(async (asset) => {
          const response = await fetch(asset, { cache: 'no-cache' });
          if (!response || !response.ok) {
            throw new Error(`Не удалось загрузить обязательный ресурс: ${asset}`);
          }
          return [asset, response];
        })
      );

      await Promise.all(
        requiredEntries.map(([asset, response]) => cache.put(asset, response))
      );

      await Promise.allSettled(
        OPTIONAL_FILES.map(async (asset) => {
          try {
            const response = await fetch(asset, { cache: 'no-cache' });
            if (response && response.ok) {
              await cache.put(asset, response);
            }
          } catch (_) {}
        })
      );

      await self.skipWaiting();
    } catch (err) {
      if (cacheCreated) {
        await caches.delete(CACHE_NAME).catch(() => {});
      }
      throw err;
    }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => (
          name.startsWith(CACHE_PREFIX) &&
          /^myfinance-pwa-\d+\.\d+\.\d+$/.test(name) &&
          name !== CACHE_NAME
        ))
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !isWithinBasePath(url.pathname)) return;

  const fallbackIndex = `${BASE_PATH}index.html`;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          await cache.put(fallbackIndex, response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(fallbackIndex)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);
      if (response && response.ok) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      return Response.error();
    }
  })());
});
