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
          injectRegister: null,
          includeAssets: [],
          manifest: false,
          workbox: {
            skipWaiting: true,
            clientsClaim: true,
            cleanupOutdatedCaches: true,
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            globPatterns: [
              'index.html',
              'manifest.webmanifest',
              'pwa-192x192.png',
              'apple-touch-icon.png',
            ],
            globIgnores: ['**/*.map'],
            navigateFallback: 'index.html',
            navigateFallbackAllowlist: [/^\/(?!api\/|admin)/],
            navigateFallbackDenylist: [/^\/api\//, /^\/admin/, /^\/firebase-messaging-sw\.js$/],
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
                  url.pathname !== '/firebase-messaging-sw.js' &&
                  /\.(?:js|mjs|css|json|webmanifest|woff2?)$/i.test(url.pathname),
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 'krypton-static-bundles',
                  expiration: {
                    maxEntries: 150,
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
          // In dev mode, VitePWA generates a broken AMD+importScripts worker under type:'module'.
          // Instead, PwaManager registers the classic /sw.js worker directly in dev mode.
          devOptions: {
            enabled: false,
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
      {
        name: 'krypton-prioritize-head-css',
        enforce: 'post' as const,
        transformIndexHtml(html: string) {
          const cssLinks: string[] = [];
          const stripped = html.replace(
            /\s*<link rel="stylesheet" crossorigin href="(\/assets\/[^"]+\.css)">\s*/g,
            (_match, href: string) => {
              cssLinks.push(href);
              return '\n';
            }
          );
          if (cssLinks.length === 0) return html;
          const asyncLinksHtml = cssLinks
            .map((href, index) => {
              const idAttr = index === 0 ? 'id="krypton-main-css" ' : '';
              return `<link ${idAttr}data-async-css="1" rel="stylesheet" crossorigin href="${href}" media="print" />\n    <noscript><link rel="stylesheet" crossorigin href="${href}" /></noscript>`;
            })
            .join('\n    ');
          return stripped.replace(
            /(<script type="module" crossorigin)/,
            `${asyncLinksHtml}\n    $1`
          );
        },
      },
      ...pwaPlugin,
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
      alias: {
        '@': ROOT_DIR,
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'three',
        'three/examples/jsm/environments/RoomEnvironment.js',
      ],
    },
    build: {
      target: 'es2022',
      sourcemap: true,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('node_modules/firebase/') || id.includes('@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('node_modules/three/')) {
              return 'vendor-three';
            }
            if (id.includes('node_modules/motion/')) {
              return 'vendor-motion';
            }
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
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
