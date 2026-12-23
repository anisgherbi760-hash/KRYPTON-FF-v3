const CACHE_PREFIX = 'krypton-ff-';
const SHELL_CACHE = 'krypton-ff-shell-v6';
const ASSET_CACHE = 'krypton-ff-assets-v6';

const CORE_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/assets/aistudio/1797592627903_d8ac7841.jpg',
  '/assets/aistudio/726f6f6b-63d7-4b59-81b8-774853ccdad1_cc4d1e38.jpeg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.allSettled(
        CORE_SHELL_ASSETS.map(async (asset) => {
          const res = await fetch(asset, { cache: 'reload' });
          if (res.ok && res.type === 'basic') {
            await cache.put(asset, res.clone());
          }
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

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (
    isPrivateOrApiPath(url.pathname) ||
    request.headers.has('Authorization') ||
    request.cache === 'no-store'
  ) {
    return;
  }

  // Navigation requests: Network-first, falling back to cached app shell so the site opens offline
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const response = await fetch(request);
          if (response.ok && response.type === 'basic') {
            const ct = response.headers.get('Content-Type') || '';
            if (/text\/html/i.test(ct)) {
              await cache.put('/', response.clone());
            }
          }
          return response;
        } catch {
          return (
            (await cache.match(request)) ||
            (await cache.match('/')) ||
            (await cache.match('/index.html')) ||
            new Response(
              `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KRYPTON FF</title></head><body style="background:#080B16;color:#F8FAFC;font-family:sans-serif;text-align:center;padding:60px 20px"><h1>KRYPTON FF</h1><p>أنت غير متصل حالياً — افتح التطبيق مرة واحدة بالإنترنت لتفعيله أوفلاين.</p><button onclick="location.reload()" style="background:#00E5FF;color:#080B16;border:0;padding:12px 24px;border-radius:10px;font-weight:bold;cursor:pointer">إعادة المحاولة</button></body></html>`,
              { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            )
          );
        }
      })()
    );
    return;
  }

  // Static app bundles, modules & media: cache fallback so UI + AI + games work offline
  const isCacheableStatic =
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/node_modules/.vite/') ||
    url.pathname === '/@react-refresh' ||
    /\.(?:js|mjs|ts|tsx|css|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|json|webmanifest)$/i.test(
      url.pathname
    );

  if (!isCacheableStatic) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(ASSET_CACHE);
      const cached = await cache.match(request);

      const networkFetch = fetch(request)
        .then(async (response) => {
          const cc = response.headers.get('Cache-Control') || '';
          const ct = response.headers.get('Content-Type') || '';
          if (
            response.ok &&
            response.type === 'basic' &&
            !/text\/html/i.test(ct) &&
            !/private|no-store/i.test(cc)
          ) {
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const fresh = await networkFetch;
      if (fresh) return fresh;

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
