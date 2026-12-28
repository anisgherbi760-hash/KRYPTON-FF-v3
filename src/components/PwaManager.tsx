import { RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
export { PWAInstallButton, usePWAInstall } from './PwaInstallButton.tsx';

export function PwaManager(_props: { onOpenOfflineAi?: () => void } = {}) {
  const [updating, setUpdating] = useState(false);
  const [needRefresh, setNeedRefresh] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (import.meta.env.DEV || typeof window === 'undefined') return;
    let cancelled = false;
    let idleId = 0;
    let timerId = 0;

    const startRegistration = () => {
      if (cancelled) return;
      try {
        updateSwRef.current = registerSW({
          immediate: false,
          onNeedRefresh() {
            if (!cancelled) setNeedRefresh(true);
          },
          onRegisteredSW(_swUrl, registration) {
            if (registration && !cancelled) {
              registrationRef.current = registration;
            }
          },
          onRegisterError() {
            // ignore background SW errors on restricted browsers
          },
        });
      } catch {
        // ignore if virtual:pwa-register is unavailable
      }
    };

    const scheduleIdle = () => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(startRegistration, { timeout: 4500 });
      } else {
        timerId = window.setTimeout(startRegistration, 3200);
      }
    };

    if (document.readyState === 'complete') {
      scheduleIdle();
    } else {
      window.addEventListener('load', scheduleIdle, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleIdle);
      const win = window as Window & { cancelIdleCallback?: (id: number) => void };
      if (idleId && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);

  // In Vite dev mode, virtual:pwa-register is a no-op stub.
  // Register our classic /sw.js directly after idle (and clean up any stale /dev-sw.js worker).
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          if ('caches' in window) {
            const keys = await window.caches.keys();
            await Promise.all(
              keys
                .filter(
                  (k) =>
                    k.startsWith('krypton-ff-') &&
                    k !== 'krypton-ff-shell-v13' &&
                    k !== 'krypton-ff-assets-v13'
                )
                .map((k) => window.caches.delete(k))
            );
          }
          const existing = await navigator.serviceWorker.getRegistrations();
          await Promise.all(
            existing
              .filter((r) => {
                const url =
                  r.active?.scriptURL ||
                  r.installing?.scriptURL ||
                  r.waiting?.scriptURL ||
                  '';
                return url.includes('dev-sw.js');
              })
              .map((r) => r.unregister())
          );
          if (cancelled) return;
          const reg = await navigator.serviceWorker.register('/sw.js', {
            scope: '/',
          });
          if (reg && typeof reg.update === 'function') {
            await reg.update().catch(() => {});
          }
          if (!cancelled && reg) {
            registrationRef.current = reg;
          }
        } catch (err) {
          if (import.meta.env.DEV) {
            console.warn('Dev SW registration skipped:', err);
          }
        }
      })();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const checkForUpdate = () => {
      void registrationRef.current?.update().catch(() => {});
    };

    const intervalId = window.setInterval(checkForUpdate, 30 * 60 * 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const handleUpdateNow = async () => {
    if (updating) return;
    setUpdating(true);
    try {
      await updateSwRef.current?.(true);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <>
      {needRefresh && (
        <div
          dir="rtl"
          role="status"
          aria-live="polite"
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-auto sm:right-5 sm:max-w-sm z-50 rounded-2xl border border-[#00E5FF]/45 bg-[#0E1326]/95 backdrop-blur-md p-4 shadow-2xl shadow-black/60"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 text-right min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-[#00E5FF]">
                <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                <span>تحديث جديد متاح — KRYPTON FF</span>
              </div>
              <p className="text-[11px] leading-relaxed text-[#CBD5E1]">
                يتوفر إصدار أحدث من التطبيق. حدّث الآن دون فقدان جلسة حسابك.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNeedRefresh(false)}
              aria-label="إغلاق إشعار التحديث"
              className="rounded-lg p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center shrink-0 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleUpdateNow()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#00E5FF] px-3 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${updating ? 'animate-spin' : ''}`}
              />
              <span>{updating ? 'جارٍ التحديث...' : 'تحديث التطبيق الآن'}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
