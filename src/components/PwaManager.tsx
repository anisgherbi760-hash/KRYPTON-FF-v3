import { Download, RefreshCw, Share, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/45 bg-[#1F1F1F] px-2.5 py-2 text-xs font-semibold text-[#D4AF37] hover:border-[#D4AF37] hover:bg-[#262626] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer'
            : 'w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/45 bg-[#1F1F1F] px-3 py-2.5 text-sm font-semibold text-[#D4AF37] hover:border-[#D4AF37] cursor-pointer'
        }
        title="تثبيت تطبيق KRYPTON FF"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1F1F1F] px-2.5 py-2 text-xs font-semibold text-[#94A3B8] hover:border-[#D4AF37]/60 hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer'
              : 'w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#1F1F1F] px-3 py-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer'
          }
        >
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
          <span>تثبيت على iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div
              dir="rtl"
              className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#171717] p-5 shadow-2xl space-y-3 text-right"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
                  تثبيت KRYPTON FF على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-1 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
                <li className="flex items-center gap-2">
                  <Share className="h-4 w-4 text-[#D4AF37] shrink-0" />
                  <span>1. اضغط على زر المشاركة (Share) في متصفح Safari.</span>
                </li>
                <li>
                  2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-lg bg-[#D4AF37] py-2 text-xs font-semibold text-[#171717] hover:bg-[#E5C158] cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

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
          if (!cancelled) {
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
