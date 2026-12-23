import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const ROOT_DIR =
  import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));

function readAppPackageVersion(): string {
  try {
    const raw = fs.readFileSync(path.resolve(ROOT_DIR, 'package.json'), 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version?.trim() || '3.1.0';
  } catch {
    return '3.1.0';
  }
}

export default defineConfig(async () => {
  const appVersion = readAppPackageVersion();
  const commitSha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim() ||
    process.env.GITHUB_SHA?.trim() ||
    'local-dev';
  const buildDate = new Date().toISOString();

  let pwaPlugin: any[] = [];
  try {
    const pwaModule = await import('vite-plugin-pwa');
    if (pwaModule && pwaModule.VitePWA) {
      pwaPlugin = [
        pwaModule.VitePWA({
          registerType: 'autoUpdate',
          includeAssets: [
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'assets/aistudio/image_d15e3a7d.png',
            'assets/aistudio/1797592627903_d8ac7841.jpg',
            'assets/aistudio/726f6f6b-63d7-4b59-81b8-774853ccdad1_cc4d1e38.jpeg',
          ],
          manifest: {
            id: '/',
            name: 'KRYPTON FF — فحص حسابات Free Fire وPUBG Mobile',
            short_name: 'KRYPTON FF',
            description:
              'KRYPTON FF — منصة احترافية لفحص حسابات Free Fire وPUBG Mobile عبر UID، بطاقات KRYPTON DNA، ومساعد وألعاب ذكاء اصطناعي أوفلاين.',
            theme_color: '#080B16',
            background_color: '#080B16',
            display: 'standalone',
            orientation: 'portrait-primary',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: '/pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
              },
              {
                src: '/pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
              },
            ],
          },
          workbox: {
            skipWaiting: true,
            clientsClaim: true,
            cleanupOutdatedCaches: true,
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest}'],
            navigateFallback: 'index.html',
            navigateFallbackAllowlist: [/^\/(?!api\/|admin)/],
            navigateFallbackDenylist: [/^\/api\//, /^\/admin/],
            runtimeCaching: [
              {
                urlPattern: /^\/api\/.*/i,
                handler: 'NetworkOnly',
              },
              {
                urlPattern: ({ url, sameOrigin }) =>
                  sameOrigin &&
                  !url.pathname.startsWith('/api/') &&
                  !url.pathname.startsWith('/admin') &&
                  (url.pathname.startsWith('/src/') ||
                    url.pathname.startsWith('/@vite/') ||
                    url.pathname.startsWith('/@id/') ||
                    url.pathname.startsWith('/@fs/') ||
                    url.pathname.startsWith('/node_modules/.vite/') ||
                    url.pathname === '/@react-refresh'),
                handler: 'NetworkFirst',
                options: {
                  cacheName: 'krypton-dev-modules',
                  networkTimeoutSeconds: 1.5,
                  expiration: {
                    maxEntries: 250,
                    maxAgeSeconds: 60 * 60 * 24 * 7,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: ({ url, sameOrigin }) =>
                  sameOrigin &&
                  !url.pathname.startsWith('/api/') &&
                  !url.pathname.startsWith('/admin') &&
                  /\.(?:js|mjs|css|json|webmanifest|woff2?)$/i.test(url.pathname),
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 'krypton-static-bundles',
                  expiration: {
                    maxEntries: 120,
                    maxAgeSeconds: 60 * 60 * 24 * 30,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
              {
                urlPattern: /\.(?:png|jpg|jpeg|svg|webp|ico)$/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'krypton-images-cache',
                  expiration: {
                    maxEntries: 80,
                    maxAgeSeconds: 60 * 60 * 24 * 30,
                  },
                  cacheableResponse: {
                    statuses: [0, 200],
                  },
                },
              },
            ],
          },
          devOptions: {
            enabled: true,
            type: 'module',
            navigateFallback: 'index.html',
            navigateFallbackAllowlist: [/^\/(?!api\/|admin)/],
          },
        }),
      ];
    }
  } catch {
    // If vite-plugin-pwa is missing from cache, build continues smoothly without PWA
  }

  return {
    base: '/',
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __GIT_COMMIT_SHA__: JSON.stringify(commitSha),
      __BUILD_DATE__: JSON.stringify(buildDate),
    },
    plugins: [
      react(),
      tailwindcss(),
      ...pwaPlugin,
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': ROOT_DIR,
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
