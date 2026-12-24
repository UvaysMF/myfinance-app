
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
  return pathname.startsWith(BASE_PATH);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    try {
      for (const file of REQUIRED_FILES) {
        const response = await fetch(file, { cache: 'no-cache' });
        if (!response.ok) {
          throw new Error(`Не удалось загрузить ${file}`);
        }
        await cache.put(file, response);
      }

      await Promise.allSettled(
        OPTIONAL_FILES.map(async file => {
          const response = await fetch(file, { cache: 'no-cache' });
          if (response.ok) {
            await cache.put(file, response);
          }
        })
      );

      await self.skipWaiting();
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();

    await Promise.all(
      keys
        .filter(key =>
          key.startsWith(CACHE_PREFIX) &&
          key !== CACHE_NAME &&
          /^myfinance-pwa-\d+\.\d+\.\d+$/.test(key)
        )
        .map(key => caches.delete(key))
    );

    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (
    url.origin !== self.location.origin ||
    !isWithinBasePath(url.pathname)
  ) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(`${BASE_PATH}index.html`, response.clone());
        }
        return response;
      } catch {
        return await caches.match(`${BASE_PATH}index.html`);
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    try {
      const response = await fetch(request);

      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }

      return response;
    } catch {
      return caches.match(`${BASE_PATH}index.html`);
    }
  })());
});
