import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

function getStoredLang(): 'ar' | 'en' | 'fr' {
  if (typeof window === 'undefined') return 'ar';
  try {
    const raw = window.localStorage.getItem('krypton_lang');
    if (raw === 'en' || raw === 'fr' || raw === 'ar') return raw;
  } catch {
    // ignore storage errors
  }
  return 'ar';
}

function isChunkLoadError(message: string | null): boolean {
  if (!message) return false;
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(
    message
  );
}

const ERROR_COPY = {
  ar: {
    dir: 'rtl' as const,
    body: 'حدث خطأ غير متوقع في عرض الواجهة. يمكنك إعادة تحميل الصفحة أو العودة للرئيسية للمتابعة.',
    chunkBody:
      'تم نشر تحديث جديد للموقع وتحتاج الصفحة إلى تحديث الملفات المؤقتة. اضغط إعادة التحميل للمتابعة بسلاسة.',
    reload: 'إعادة التحميل',
    home: 'العودة للرئيسية',
  },
  en: {
    dir: 'ltr' as const,
    body: 'An unexpected display error occurred. Reload the page or return home to continue.',
    chunkBody:
      'A newer version of the site was deployed and cached files need refreshing. Click Reload to continue smoothly.',
    reload: 'Reload',
    home: 'Back to Home',
  },
  fr: {
    dir: 'ltr' as const,
    body: 'Une erreur d’affichage inattendue est survenue. Rechargez la page ou retournez à l’accueil.',
    chunkBody:
      'Une nouvelle version du site a été déployée et le cache doit être actualisé. Cliquez sur Recharger pour continuer.',
    reload: 'Recharger',
    home: 'Retour à l’accueil',
  },
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Unexpected rendering error.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('KRYPTON FF UI recovered from error:', error, info);
  }

  private clearCachesThen = async (navigate: () => void) => {
    try {
      if (typeof window !== 'undefined' && 'caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(
          keys
            .filter((key) => key.startsWith('krypton-ff-'))
            .map((key) => window.caches.delete(key))
        );
      }
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.update()));
      }
    } catch {
      // proceed to reload anyway
    }
    navigate();
  };

  private handleReload = () => {
    void this.clearCachesThen(() => {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    });
  };

  private handleResetHome = () => {
    this.setState({ hasError: false, errorMessage: null });
    void this.clearCachesThen(() => {
      if (typeof window !== 'undefined') {
        window.location.assign('/');
      }
    });
  };

  render() {
    if (this.state.hasError) {
      const lang = getStoredLang();
      const copy = ERROR_COPY[lang];
      const chunkError = isChunkLoadError(this.state.errorMessage);
      return (
        <div
          dir={copy.dir}
          className="min-h-screen bg-[#080B16] text-[#F8FAFC] flex items-center justify-center p-4 sm:p-6"
        >
          <div className="max-w-md w-full rounded-2xl border border-[#00E5FF]/30 bg-[#0E1326] p-5 sm:p-6 text-center space-y-4 shadow-[0_20px_60px_rgba(0,0,0,0.65),0_0_32px_rgba(0,229,255,0.12)]">
            <h1 className="font-display text-2xl font-bold bg-gradient-to-r from-[#00E5FF] via-[#2563EB] to-[#9333EA] bg-clip-text text-transparent">
              KRYPTON FF
            </h1>
            <p className="text-sm text-[#94A3B8]">
              {chunkError ? copy.chunkBody : copy.body}
            </p>
            {this.state.errorMessage && !chunkError && (
              <p className="text-xs font-mono-tabular text-red-300 break-words rounded-lg border border-red-500/25 bg-red-500/10 p-2.5">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#00E5FF] to-[#2563EB] px-5 py-2.5 text-sm font-bold text-[#080B16] cursor-pointer hover:brightness-110 transition"
              >
                {copy.reload}
              </button>
              <button
                type="button"
                onClick={this.handleResetHome}
                className="min-h-[44px] rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-[#F8FAFC] cursor-pointer hover:border-[#00E5FF]/50 transition"
              >
                {copy.home}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
