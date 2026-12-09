import { CheckCircle2, Loader2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PublicAppConfig } from '../types/krypton.ts';

export interface TurnstilePayload {
  turnstileToken?: string;
  challengeProof?: string;
}

export type CaptchaPayload = TurnstilePayload;

interface TurnstileWidgetProps {
  config?: PublicAppConfig | null;
  siteKey?: string | null;
  refreshSignal?: number;
  onChange: (payload: TurnstilePayload) => void;
  lang?: 'ar' | 'en' | 'fr';
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement | string,
        options: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback: (token: string) => void;
          'error-callback'?: () => void;
          'expired-callback'?: () => void;
          'timeout-callback'?: () => void;
          hl?: string;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

const COPY = {
  ar: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'التحقق البشري الآمن',
    loading: 'جاري تحميل نظام التحقق من Cloudflare...',
    success: 'تم التحقق بنجاح',
    error: 'فشل التحقق الأمني. يرجى المحاولة مرة أخرى.',
    expired: 'انتهت صلاحية رمز التحقق. يرجى إعادة التحقق.',
    retry: 'إعادة المحاولة',
  },
  en: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'Secure Human Verification',
    loading: 'Loading Cloudflare verification...',
    success: 'Verification Successful',
    error: 'Verification failed. Please try again.',
    expired: 'Verification token expired. Please verify again.',
    retry: 'Retry',
  },
  fr: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'Vérification humaine sécurisée',
    loading: 'Chargement de la vérification Cloudflare...',
    success: 'Vérification réussie',
    error: 'Échec de la vérification. Veuillez réessayer.',
    expired: 'Jeton de vérification expiré. Veuillez recommencer.',
    retry: 'Réessayer',
  },
};

export function TurnstileWidget({
  config,
  siteKey,
  refreshSignal = 0,
  onChange,
  lang = 'ar',
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'expired'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  const c = COPY[lang] || COPY.ar;
  const effectiveSiteKey =
    siteKey ||
    config?.turnstileSiteKey ||
    import.meta.env.VITE_TURNSTILE_SITE_KEY ||
    '1x00000000000000000000AA';

  useEffect(() => {
    if (window.turnstile) {
      setScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById('cloudflare-turnstile-script');
    if (existingScript) {
      setScriptLoaded(true);
      return;
    }

    const script = document.createElement('script');
    script.id = 'cloudflare-turnstile-script';
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    script.onerror = () => {
      setStatus('error');
      setErrorMsg('تعذّر تحميل برنامج التحقق Cloudflare Turnstile.');
    };
    document.head.appendChild(script);
  }, []);

  const renderWidget = useCallback(() => {
    if (!scriptLoaded || !window.turnstile || !containerRef.current) return;
    try {
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      containerRef.current.innerHTML = '';
      setStatus('loading');
      setErrorMsg(null);

      const id = window.turnstile.render(containerRef.current, {
        sitekey: effectiveSiteKey,
        theme: 'dark',
        hl: lang,
        callback: (token: string) => {
          setStatus('success');
          setErrorMsg(null);
          onChange({ turnstileToken: token });
        },
        'error-callback': () => {
          setStatus('error');
          setErrorMsg(c.error);
          onChange({});
        },
        'expired-callback': () => {
          setStatus('expired');
          setErrorMsg(c.expired);
          onChange({});
        },
        'timeout-callback': () => {
          setStatus('expired');
          setErrorMsg(c.expired);
          onChange({});
        },
      });
      widgetIdRef.current = id;
    } catch {
      setStatus('error');
      setErrorMsg(c.error);
    }
  }, [scriptLoaded, effectiveSiteKey, lang, onChange, c]);

  useEffect(() => {
    renderWidget();
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore
        }
        widgetIdRef.current = null;
      }
    };
  }, [renderWidget, refreshSignal]);

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-white/10 bg-[#06090D] p-3.5 sm:p-4 space-y-2.5 shadow-inner transition-colors"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              status === 'success'
                ? 'bg-[#18B982]/15 border-[#18B982]/45 text-[#18B982]'
                : status === 'error' || status === 'expired'
                ? 'bg-red-500/15 border-red-400/40 text-red-300'
                : 'bg-[#111820] border-white/10 text-[#22D3EE]'
            }`}
          >
            {status === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : status === 'error' || status === 'expired' ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
          </div>
          <div>
            <div className="font-display text-xs font-bold text-[#F8FAFC] tracking-wide flex items-center gap-1.5">
              <span>{c.title}</span>
              {status === 'success' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#18B982]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#18B982]">
                  <span>{c.success}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#94A3B8]">{c.subtitle}</p>
          </div>
        </div>

        {(status === 'error' || status === 'expired') && (
          <button
            type="button"
            onClick={() => renderWidget()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#111820] px-2.5 py-1 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#18B982] hover:text-[#18B982] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{c.retry}</span>
          </button>
        )}
      </div>

      <div className="min-h-[68px] flex items-center justify-center py-1">
        {!scriptLoaded && (
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <Loader2 className="h-4 w-4 animate-spin text-[#18B982]" />
            <span>{c.loading}</span>
          </div>
        )}
        <div ref={containerRef} className="w-full flex justify-center" />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
