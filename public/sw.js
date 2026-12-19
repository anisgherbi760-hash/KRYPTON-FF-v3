
const CACHE_PREFIX = 'krypton-ff-';
const CACHE_NAME = 'krypton-ff-static-v4';

const STATIC_ASSETS = [
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png'
];

// Install
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      // لا تفشل عملية التثبيت إذا كان أحد الأيقونات غير موجود
      await Promise.allSettled(
        STATIC_ASSETS.map((asset) => cache.add(asset))
      );

      await self.skipWaiting();
    })()
  );
});

// Activate
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheKeys = await caches.keys();

      // حذف النسخ القديمة الخاصة بهذا التطبيق فقط
      await Promise.all(
        cacheKeys
          .filter(
            (key) =>
              key.startsWith(CACHE_PREFIX) &&
              key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// تحديد المسارات التي لا يجب تخزينها
function isPrivatePath(pathname) {
  const privatePaths = [
    '/api/',
    '/auth/',
    '/login',
    '/register',
    '/otp',
    '/verify',
    '/payment',
    '/checkout',
    '/admin'
  ];

  return privatePaths.some((path) =>
    pathname.startsWith(path)
  );
}

// Fetch
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // لا نتدخل في الطلبات غير GET
  if (request.method !== 'GET') return;

  // الطلبات الخارجية تبقى على الشبكة
  if (url.origin !== self.location.origin) return;

  // عدم تخزين بيانات المستخدم أو الطلبات الحساسة
  if (
    isPrivatePath(url.pathname) ||
    request.headers.has('Authorization') ||
    request.cache === 'no-store'
  ) {
    return;
  }

  // صفحات الموقع: الشبكة أولاً لضمان ظهور آخر إصدار
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          return await fetch(request);
        } catch {
          return new Response(
            `<!DOCTYPE html>
            <html lang="ar" dir="rtl">
              <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1">
                <meta name="theme-color" content="#090D12">
                <title>KRYPTON FF</title>
                <style>
                  body {
                    background:#090D12;
                    color:white;
                    font-family:Arial,sans-serif;
                    text-align:center;
                    padding:60px 20px;
                  }
                  button {
                    background:#e50914;
                    color:white;
                    border:0;
                    padding:12px 25px;
                    border-radius:8px;
                    cursor:pointer;
                  }
                </style>
              </head>
              <body>
                <h1>KRYPTON FF</h1>
                <p>أنت غير متصل بالإنترنت حالياً.</p>
                <button onclick="location.reload()">إعادة المحاولة</button>
              </body>
            </html>`,
            {
              status: 503,
              headers: {
                'Content-Type': 'text/html; charset=utf-8'
              }
            }
          );
        }
      })()
    );

    return;
  }

  // تخزين الأيقونات والصور الثابتة فقط (تجنب تخزين ملفات JS/CSS الديناميكية لتفادي أخطاء الإصدارات القديمة)
  const isStaticAsset =
    (url.pathname.startsWith('/assets/') &&
      /\.(?:png|jpe?g|webp|gif|ico|woff2?)$/i.test(url.pathname)) ||
    [
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/apple-touch-icon.png'
    ].includes(url.pathname);

  if (!isStaticAsset) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);

      try {
        const response = await fetch(request);

        const cacheControl =
          response.headers.get('Cache-Control') || '';
        const contentType =
          response.headers.get('Content-Type') || '';

        // تخزين استجابات الملفات العامة الصحيحة فقط (رفض text/html حتى لا تُخزّن صفحة بديلة)
        if (
          response.ok &&
          response.type === 'basic' &&
          !/text\/html/i.test(contentType) &&
          !/private|no-store/i.test(cacheControl) &&
          !response.headers.get('Vary')?.includes('*')
        ) {
          await cache.put(request, response.clone());
        }

        return response;
      } catch {
        const cachedResponse = await cache.match(request);

        if (cachedResponse) {
          return cachedResponse;
        }

        return new Response('الملف غير متاح دون اتصال.', {
          status: 503,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8'
          }
        });
      }
    })()
  );
});

// استقبال أمر تحديث Service Worker
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
