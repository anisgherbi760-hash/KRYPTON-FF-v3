const CACHE_PREFIX = 'krypton-ff-';
const SHELL_CACHE = 'krypton-ff-shell-v10';
const ASSET_CACHE = 'krypton-ff-assets-v10';

const CORE_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/krypton-intro-poster.webp',
  '/assets/aistudio/1797592627903_d8ac7841.jpg',
  '/assets/aistudio/726f6f6b-63d7-4b59-81b8-774853ccdad1_cc4d1e38.jpeg',
  '/assets/freefire/ff_app_icon.png',
  '/assets/pubg/pubg_app_icon.png',
];

function isPrivateOrApiPath(pathname) {
  const blocked = [
    '/api/',
    '/auth/',
    '/login',
    '/register',
    '/otp',
    '/verify',
    '/payment',
    '/checkout',
    '/admin',
  ];
  return blocked.some((p) => pathname.startsWith(p));
}

function isDevModulePath(pathname) {
  return (
    pathname.startsWith('/src/') ||
    pathname.startsWith('/@vite/') ||
    pathname.startsWith('/@id/') ||
    pathname.startsWith('/@fs/') ||
    pathname.startsWith('/node_modules/.vite/') ||
    pathname === '/@react-refresh'
  );
}

function isStaticAssetPath(pathname) {
  return /\.(?:js|mjs|ts|tsx|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json|webmanifest)$/i.test(
    pathname
  );
}

function fetchWithTimeout(request, timeoutMs) {
  return new Promise((resolve, reject) => {
    const controller =
      typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) controller.abort();
      reject(new Error('network-timeout'));
    }, timeoutMs);

    fetch(request, controller ? { signal: controller.signal } : undefined)
      .then((res) => {
        clearTimeout(timer);
        resolve(res);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function cacheValidResponse(cache, request, response, rejectHtml) {
  if (!response || !response.ok) return false;
  if (response.type !== 'basic' && response.type !== 'default') return false;
  const cc = response.headers.get('Cache-Control') || '';
  if (/private|no-store/i.test(cc)) return false;
  if (rejectHtml) {
    const ct = response.headers.get('Content-Type') || '';
    if (/text\/html/i.test(ct)) return false;
  }
  try {
    await cache.put(request, response.clone());
    return true;
  } catch {
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        CORE_SHELL_ASSETS.map(async (asset) => {
          const res = await fetch(asset, { cache: 'reload' });
          await cacheValidResponse(
            cache,
            asset,
            res,
            asset !== '/' && asset !== '/index.html'
          );
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith(CACHE_PREFIX) &&
              key !== SHELL_CACHE &&
              key !== ASSET_CACHE
          )
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API, auth, payment, or admin routes
  if (
    isPrivateOrApiPath(url.pathname) ||
    request.headers.has('Authorization') ||
    request.cache === 'no-store'
  ) {
    return;
  }

  // Skip Vite dev-sw helper files so no recursion happens
  if (
    url.pathname === '/sw.js' ||
    url.pathname === '/dev-sw.js' ||
    url.pathname.startsWith('/workbox-')
  ) {
    return;
  }

  // Navigation requests (HTML): Network-first (2.5s timeout), falling back to cached shell
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const response = await fetchWithTimeout(request, 2500);
          const ct = response.headers.get('Content-Type') || '';
          if (response.ok && /text\/html/i.test(ct)) {
            await cache.put('/', response.clone());
            await cache.put('/index.html', response.clone());
          }
          return response;
        } catch {
          return (
            (await cache.match(request)) ||
            (await cache.match('/')) ||
            (await cache.match('/index.html')) ||
            new Response(
              `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KRYPTON FF</title></head><body style="background:#080B16;color:#F8FAFC;font-family:sans-serif;text-align:center;padding:60px 20px"><h1>KRYPTON FF</h1><p>أنت غير متصل بالإنترنت حالياً — افتح الموقع مرة واحدة بالإنترنت لحفظه وتشغيله أوفلاين.</p><button onclick="location.reload()" style="background:#00E5FF;color:#080B16;border:0;padding:12px 24px;border-radius:10px;font-weight:bold;cursor:pointer">إعادة المحاولة</button></body></html>`,
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            )
          );
        }
      })()
    );
    return;
  }

  const isDevMod = isDevModulePath(url.pathname);
  const isStatic = isStaticAssetPath(url.pathname);
  if (!isDevMod && !isStatic) return;

  // Dev source modules & Vite deps: Network-first (12s timeout) so large modules never abort prematurely,
  // with cache fallback when genuinely offline.
  if (isDevMod) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        try {
          const response = await fetchWithTimeout(request, 12000);
          await cacheValidResponse(cache, request, response, true);
          return response;
        } catch {
          return (
            (await cache.match(request)) ||
            (await cache.match(request, { ignoreSearch: true })) ||
            new Response('', { status: 504, statusText: 'Offline' })
          );
        }
      })()
    );
    return;
  }

  // Static assets (icons, images, fonts, CSS, JS, manifest): Cache-first with background refresh
  event.respondWith(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      const assetCache = await caches.open(ASSET_CACHE);
      const cached =
        (await assetCache.match(request)) ||
        (await shellCache.match(request));

      const networkFetch = fetchWithTimeout(request, 4000)
        .then(async (response) => {
          await cacheValidResponse(assetCache, request, response, true);
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const fresh = await networkFetch;
      if (fresh) return fresh;

      const looseMatch =
        (await assetCache.match(request, { ignoreSearch: true })) ||
        (await shellCache.match(request, { ignoreSearch: true }));
      if (looseMatch) return looseMatch;

      return new Response('Offline resource unavailable', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
