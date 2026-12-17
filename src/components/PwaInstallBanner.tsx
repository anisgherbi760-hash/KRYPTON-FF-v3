import { Download, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaInstallBanner() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check if already in standalone mode
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;

    if (isStandalone) {
      return;
    }

    // Check dismissal state in localStorage
    try {
      const dismissed = window.localStorage.getItem('krypton_pwa_dismissed');
      if (dismissed === '1') {
        return;
      }
    } catch {
      // ignore
    }

    // Detect iOS Safari
    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    setIsIOS(ios);

    if (ios) {
      // Show iOS instruction banner after 3 seconds
      const timer = setTimeout(() => {
        setShowBanner(true);
      }, 3000);
      return () => clearTimeout(timer);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowBanner(true);
    };

    window.addEventListener(
      'beforeinstallprompt',
      handleBeforeInstallPrompt
    );

    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      return;
    }
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choiceResult = await deferredPrompt.userChoice;
      if (choiceResult.outcome === 'accepted') {
        setShowBanner(false);
      }
    } catch {
      // ignore
    } finally {
      setInstalling(false);
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    setShowBanner(false);
    try {
      window.localStorage.setItem('krypton_pwa_dismissed', '1');
    } catch {
      // ignore
    }
  };

  if (!showBanner) return null;

  return (
    <div
      role="region"
      aria-label="PWA Installation"
      className="relative z-40 border-b border-[#D4AF37]/30 bg-gradient-to-r from-[#171717] via-[#0B1016] to-[#171717] px-3 sm:px-4 py-2.5 text-xs text-[#F8FAFC] shadow-lg"
    >
      <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="rounded-lg bg-[#D4AF37]/20 border border-[#D4AF37]/40 p-1.5 text-[#D4AF37] shrink-0">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <span className="font-display font-bold text-[#D4AF37]">
              KRYPTON FF App
            </span>
            <span className="text-[#94A3B8] ms-2 break-words">
              {isIOS
                ? 'Install on iOS: Tap Share (📤) then "Add to Home Screen".'
                : 'Install KRYPTON FF for instant access & offline checker.'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isIOS && deferredPrompt && (
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleInstallClick()}
              className="min-h-[38px] rounded-lg bg-[#D4AF37] px-3.5 py-1.5 font-bold text-[#171717] hover:bg-[#E5C158] disabled:opacity-60 flex items-center gap-1.5 cursor-pointer shadow-sm"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{installing ? 'Installing...' : 'Install App'}</span>
            </button>
          )}

          <button
            type="button"
            aria-label="Dismiss"
            onClick={handleDismiss}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
