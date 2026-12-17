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
  action?: string;
  humanVerificationEnabled?: boolean;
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
          action?: string;
          callback: (token: string) => void;
          'error-callback'?: (errorCode?: string) => void;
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

const TEST_KEY_PATTERN = /^[123]x0{8,}[a-z0-9]*$/i;

const PLACEHOLDER_KEYS = new Set([
  'VITE_TURNSTILE_SITE_KEY',
  'TURNSTILE_SITE_KEY',
  'MY_TURNSTILE_SITE_KEY',
  'YOUR_TURNSTILE_SITE_KEY',
]);

const COPY = {
  ar: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'التحقق البشري الآمن',
    loading: 'جاري تحميل نظام التحقق من Cloudflare...',
    success: 'تم التحقق بنجاح',
    error: 'فشل التحقق الأمني. يرجى المحاولة مرة أخرى.',
    domainError:
      'هذا النطاق غير مصرح به في إعدادات Cloudflare Turnstile (رمز الخطأ 110200). أضف النطاق في لوحة Cloudflare.',
    invalidKeyError:
      'مفتاح الموقع (Site Key) غير صالح في Cloudflare Turnstile. تحقق من VITE_TURNSTILE_SITE_KEY.',
    testKeyError:
      'تم حظر مفتاح الاختبار (Test Key) لأن وضع الاختبار معطّل في الإنتاج. يرجى ضبط مفاتيح Cloudflare Turnstile الحقيقية.',
    scriptError: 'تعذّر تحميل برنامج التحقق Cloudflare Turnstile. تحقق من الاتصال أو مانع الإعلانات.',
    expired: 'انتهت صلاحية رمز التحقق. يرجى إعادة التحقق.',
    missingKey:
      'مفتاح Cloudflare Turnstile للموقع (VITE_TURNSTILE_SITE_KEY) غير مضبوط في إعدادات البيئة.',
    retry: 'إعادة المحاولة',
  },
  en: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'Secure Human Verification',
    loading: 'Loading Cloudflare verification...',
    success: 'Verification Successful',
    error: 'Security verification failed. Please try again.',
    domainError:
      'Current hostname is not allowlisted in Cloudflare Turnstile (code 110200). Add this domain in Cloudflare Dashboard.',
    invalidKeyError:
      'Invalid Cloudflare Turnstile Site Key. Check VITE_TURNSTILE_SITE_KEY configuration.',
    testKeyError:
      'Cloudflare Turnstile test key detected and blocked. Test mode is disabled in production; configure real production keys.',
    scriptError:
      'Failed to load Cloudflare Turnstile script. Check your network connection or content blocker.',
    expired: 'Verification token expired. Please verify again.',
    missingKey:
      'Cloudflare Turnstile site key (VITE_TURNSTILE_SITE_KEY) is not configured in environment variables.',
    retry: 'Retry',
  },
  fr: {
    title: 'CLOUDFLARE TURNSTILE',
    subtitle: 'Vérification humaine sécurisée',
    loading: 'Chargement de la vérification Cloudflare...',
    success: 'Vérification réussie',
    error: 'Échec de la vérification de sécurité. Veuillez réessayer.',
    domainError:
      'Ce domaine n’est pas autorisé dans Cloudflare Turnstile (code 110200). Ajoutez le domaine dans Cloudflare.',
    invalidKeyError:
      'Clé site Cloudflare Turnstile invalide. Vérifiez VITE_TURNSTILE_SITE_KEY.',
    testKeyError:
      'Clé de test Turnstile détectée et bloquée. Le mode test est interdit en production ; utilisez de vraies clés.',
    scriptError:
      'Impossible de charger le script Cloudflare Turnstile. Vérifiez votre connexion ou bloqueur.',
    expired: 'Jeton de vérification expiré. Veuillez recommencer.',
    missingKey:
      'La clé site Cloudflare Turnstile (VITE_TURNSTILE_SITE_KEY) n’est pas configurée.',
    retry: 'Réessayer',
  },
};

function inspectSiteKey(val?: string | null): {
  key: string | null;
  isTestKey: boolean;
} {
  const trimmed = val?.trim().replace(/^["']|["']$/g, '').trim();
  if (!trimmed || PLACEHOLDER_KEYS.has(trimmed)) {
    return { key: null, isTestKey: false };
  }
  if (TEST_KEY_PATTERN.test(trimmed)) {
    return { key: null, isTestKey: true };
  }
  return { key: trimmed, isTestKey: false };
}

export function TurnstileWidget({
  config,
  siteKey,
  refreshSignal = 0,
  action,
  onChange,
  lang = 'ar',
}: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'expired'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [configTimedOut, setConfigTimedOut] = useState(false);

  const c = COPY[lang] || COPY.ar;

  const explicitCheck = inspectSiteKey(siteKey);
  const serverCheck = inspectSiteKey(config?.turnstileSiteKey);
  const envCheck = inspectSiteKey(
    import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined
  );

  const testKeyDetected =
    Boolean(config?.turnstileTestKeyDetected) ||
    explicitCheck.isTestKey ||
    serverCheck.isTestKey ||
    envCheck.isTestKey;

  const effectiveSiteKey = testKeyDetected
    ? null
    : explicitCheck.key || serverCheck.key || envCheck.key;

  const waitingForPublicConfig =
    !effectiveSiteKey && !testKeyDetected && config === null && !configTimedOut;

  useEffect(() => {
    if (effectiveSiteKey || config !== null) return;
    const timer = window.setTimeout(() => setConfigTimedOut(true), 2500);
    return () => window.clearTimeout(timer);
  }, [effectiveSiteKey, config]);

  useEffect(() => {
    if (testKeyDetected) {
      setStatus('error');
      setErrorMsg(c.testKeyError);
      onChangeRef.current({});
      return;
    }

    if (waitingForPublicConfig) {
      setStatus('loading');
      setErrorMsg(null);
      onChangeRef.current({});
      return;
    }

    if (!effectiveSiteKey) {
      setStatus('error');
      setErrorMsg(c.missingKey);
      onChangeRef.current({});
      return;
    }

    if (window.turnstile) {
      setScriptLoaded(true);
      return;
    }

    const existingScript = document.getElementById(
      'cloudflare-turnstile-script'
    ) as HTMLScriptElement | null;
    if (existingScript) {
      const handleLoad = () => setScriptLoaded(true);
      const handleError = () => {
        setStatus('error');
        setErrorMsg(c.scriptError);
      };
      existingScript.addEventListener('load', handleLoad);
      existingScript.addEventListener('error', handleError);
      return () => {
        existingScript.removeEventListener('load', handleLoad);
        existingScript.removeEventListener('error', handleError);
      };
    }

    const script = document.createElement('script');
    script.id = 'cloudflare-turnstile-script';
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptLoaded(true);
    script.onerror = () => {
      setStatus('error');
      setErrorMsg(c.scriptError);
    };
    document.head.appendChild(script);
  }, [
    effectiveSiteKey,
    testKeyDetected,
    waitingForPublicConfig,
    c.missingKey,
    c.testKeyError,
    c.scriptError,
  ]);

  const renderWidget = useCallback(() => {
    if (testKeyDetected) {
      setStatus('error');
      setErrorMsg(c.testKeyError);
      onChangeRef.current({});
      return;
    }
    if (waitingForPublicConfig) {
      setStatus('loading');
      setErrorMsg(null);
      onChangeRef.current({});
      return;
    }
    if (!effectiveSiteKey) {
      setStatus('error');
      setErrorMsg(c.missingKey);
      onChangeRef.current({});
      return;
    }
    if (!scriptLoaded || !window.turnstile || !containerRef.current) return;
    try {
      if (widgetIdRef.current) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
      containerRef.current.innerHTML = '';
      setStatus('loading');
      setErrorMsg(null);
      onChangeRef.current({});

      const id = window.turnstile.render(containerRef.current, {
        sitekey: effectiveSiteKey,
        theme: 'dark',
        hl: lang,
        ...(action ? { action } : {}),
        callback: (token: string) => {
          setStatus('success');
          setErrorMsg(null);
          onChangeRef.current({ turnstileToken: token });
        },
        'error-callback': (errorCode?: string) => {
          setStatus('error');
          const codeStr = String(errorCode || '');
          if (codeStr === '110200') {
            setErrorMsg(c.domainError);
          } else if (
            codeStr === '110100' ||
            codeStr === '110110' ||
            codeStr === '400020'
          ) {
            setErrorMsg(c.invalidKeyError);
          } else {
            setErrorMsg(c.error);
          }
          onChangeRef.current({});
        },
        'expired-callback': () => {
          setStatus('expired');
          setErrorMsg(c.expired);
          onChangeRef.current({});
        },
        'timeout-callback': () => {
          setStatus('expired');
          setErrorMsg(c.expired);
          onChangeRef.current({});
        },
      });
      widgetIdRef.current = id;
    } catch {
      setStatus('error');
      setErrorMsg(c.error);
    }
  }, [
    scriptLoaded,
    effectiveSiteKey,
    testKeyDetected,
    waitingForPublicConfig,
    lang,
    action,
    c,
  ]);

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
      className="rounded-2xl border border-white/10 bg-[#171717] p-3.5 sm:p-4 space-y-2.5 shadow-inner transition-colors"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
              status === 'success'
                ? 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#D4AF37]'
                : status === 'error' || status === 'expired'
                ? 'bg-red-500/15 border-red-400/40 text-red-300'
                : 'bg-[#1F1F1F] border-white/10 text-[#F5F1E6]'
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
                <span className="inline-flex items-center gap-1 rounded-md bg-[#D4AF37]/20 px-1.5 py-0.5 text-[10px] font-semibold text-[#D4AF37]">
                  <span>{c.success}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#94A3B8]">{c.subtitle}</p>
          </div>
        </div>

        {(status === 'error' || status === 'expired') && !testKeyDetected && (
          <button
            type="button"
            onClick={() => renderWidget()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#1F1F1F] px-2.5 py-1 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{c.retry}</span>
          </button>
        )}
      </div>

      <div className="min-h-[68px] flex items-center justify-center py-1 overflow-x-auto max-w-full">
        {!scriptLoaded && !errorMsg && (
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <Loader2 className="h-4 w-4 animate-spin text-[#D4AF37]" />
            <span>{c.loading}</span>
          </div>
        )}
        <div
          ref={containerRef}
          className="w-full flex justify-center max-w-full [&>*]:max-w-full"
        />
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
          {errorMsg}
        </div>
      )}
    </div>
  );
}
