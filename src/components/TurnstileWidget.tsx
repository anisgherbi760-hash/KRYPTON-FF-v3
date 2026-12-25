import { CheckCircle2, Loader2, RefreshCw, ShieldAlert, ShieldCheck, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerConnectivity } from '../lib/connectivity.ts';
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
          size?: 'normal' | 'flexible' | 'compact';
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
    loading: 'جاري تجهيز التحقق الأمني...',
    readyHint: 'أكمل التحقق أعلاه للمتابعة',
    success: 'تم التحقق بنجاح',
    error: 'فشل التحقق الأمني. يرجى المحاولة مرة أخرى.',
    offlineError: 'التحقق البشري يتطلب اتصالاً بالإنترنت. تحقق من الشبكة ثم أعد المحاولة.',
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
    loading: 'Preparing security check...',
    readyHint: 'Complete the check above to continue',
    success: 'Verification Successful',
    error: 'Security verification failed. Please try again.',
    offlineError: 'Human verification requires an internet connection. Reconnect and retry.',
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
    loading: 'Préparation du contrôle de sécurité...',
    readyHint: 'Complétez la vérification ci-dessus pour continuer',
    success: 'Vérification réussie',
    error: 'Échec de la vérification de sécurité. Veuillez réessayer.',
    offlineError: 'La vérification humaine nécessite une connexion Internet. Reconnectez-vous puis réessayez.',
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

  const { isOnline: serverOnline, checkNow: recheckConnectivity } = useServerConnectivity();

  const [status, setStatus] = useState<'loading' | 'ready' | 'success' | 'error' | 'expired'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [configTimedOut, setConfigTimedOut] = useState(false);
  const [widgetMounted, setWidgetMounted] = useState(false);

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
    if (!serverOnline) {
      setStatus('error');
      setErrorMsg(c.offlineError);
      setWidgetMounted(false);
      onChangeRef.current({});
      return;
    }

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
    serverOnline,
    effectiveSiteKey,
    testKeyDetected,
    waitingForPublicConfig,
    c.missingKey,
    c.testKeyError,
    c.scriptError,
    c.offlineError,
  ]);

  const renderWidget = useCallback(() => {
    if (!serverOnline) {
      setStatus('error');
      setErrorMsg(c.offlineError);
      setWidgetMounted(false);
      onChangeRef.current({});
      return;
    }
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
      setWidgetMounted(false);
      setErrorMsg(null);
      onChangeRef.current({});

      const id = window.turnstile.render(containerRef.current, {
        sitekey: effectiveSiteKey,
        theme: 'dark',
        size: 'flexible',
        hl: lang,
        ...(action ? { action } : {}),
        callback: (token: string) => {
          setWidgetMounted(true);
          setStatus('success');
          setErrorMsg(null);
          onChangeRef.current({ turnstileToken: token });
        },
        'error-callback': (errorCode?: string) => {
          setWidgetMounted(true);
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
      window.setTimeout(() => {
        setWidgetMounted(true);
        setStatus((prev) => (prev === 'loading' ? 'ready' : prev));
      }, 350);
    } catch {
      setStatus('error');
      setErrorMsg(c.error);
    }
  }, [
    serverOnline,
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

  const handleRetryClick = async () => {
    if (!serverOnline) {
      const ok = await recheckConnectivity();
      if (!ok) {
        setStatus('error');
        setErrorMsg(c.offlineError);
        return;
      }
    }
    renderWidget();
  };

  return (
    <div
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      className="w-full max-w-full rounded-2xl border border-white/10 bg-[#171717] p-3 sm:p-4 space-y-2.5 shadow-inner transition-colors overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              status === 'success'
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : !serverOnline || status === 'error'
                ? 'bg-red-500/15 border-red-400/40 text-red-300'
                : status === 'expired'
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                : 'bg-[#1F1F1F] border-white/10 text-[#F5F1E6]'
            }`}
          >
            {status === 'success' ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : !serverOnline ? (
              <WifiOff className="h-4 w-4" />
            ) : status === 'error' || status === 'expired' ? (
              <ShieldAlert className="h-4 w-4" />
            ) : (
              <ShieldCheck className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="font-display text-xs font-bold text-[#F8FAFC] tracking-wide flex flex-wrap items-center gap-1.5">
              <span>{c.title}</span>
              {status === 'success' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-400/35 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                  <span>{c.success}</span>
                </span>
              )}
            </div>
            <p className="text-[10px] text-[#94A3B8] truncate">{c.subtitle}</p>
          </div>
        </div>

        {(status === 'error' || status === 'expired' || !serverOnline) && !testKeyDetected && (
          <button
            type="button"
            onClick={() => void handleRetryClick()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-[#1F1F1F] px-2.5 py-1 min-h-[32px] text-[11px] font-semibold text-[#F8FAFC] hover:border-[#00E5FF] hover:text-[#00E5FF] transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            <span>{c.retry}</span>
          </button>
        )}
      </div>

      <div className="relative min-h-[72px] w-full flex flex-col items-center justify-center py-1 max-w-full overflow-hidden">
        {serverOnline && (!scriptLoaded || !widgetMounted) && !errorMsg && (
          <div className="flex items-center justify-center gap-2 py-3 text-xs text-[#94A3B8]">
            <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF] shrink-0" />
            <span>{c.loading}</span>
          </div>
        )}
        <div
          ref={containerRef}
          className={`w-full flex justify-center max-w-full [&>*]:max-w-full ${
            !serverOnline ? 'hidden' : ''
          }`}
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className={`rounded-xl border px-3 py-2 text-[11px] leading-relaxed ${
            status === 'expired'
              ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
              : 'border-red-400/35 bg-red-500/10 text-red-200'
          }`}
        >
          {errorMsg}
        </div>
      )}
    </div>
  );
}
