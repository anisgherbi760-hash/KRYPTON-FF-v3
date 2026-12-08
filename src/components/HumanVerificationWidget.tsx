import { AlertCircle, RefreshCw, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import type { HumanChallenge, PublicAppConfig } from '../types/krypton.ts';

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: 'dark' | 'light' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: (errorCode?: string) => void;
          'timeout-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove?: (widgetId: string) => void;
    };
  }
}

export interface CaptchaPayload {
  turnstileToken?: string;
  challengeToken?: string;
  challengeAnswer?: string;
}

interface HumanVerificationWidgetProps {
  config: PublicAppConfig | null;
  refreshSignal: number;
  onChange: (payload: CaptchaPayload) => void;
  required?: boolean;
}

export function HumanVerificationWidget({
  config,
  refreshSignal,
  onChange,
  required = true,
}: HumanVerificationWidgetProps) {
  const turnstileRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [challenge, setChallenge] = useState<HumanChallenge | null>(null);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [answer, setAnswer] = useState('');
  const [turnstileError, setTurnstileError] = useState<string | null>(null);
  const [fallbackToMath, setFallbackToMath] = useState(false);

  const isCloudflare =
    !fallbackToMath &&
    config?.turnstileMode === 'cloudflare' &&
    Boolean(config.turnstileSiteKey);

  const loadChallenge = useCallback(async () => {
    setAnswer('');
    setChallengeError(null);
    onChangeRef.current({});
    try {
      const res = await fetch(apiUrl('/api/auth/challenge'));
      const parsed = await readJsonSafe<{
        challenge?: HumanChallenge;
        error?: string;
      }>(res);
      if (parsed.ok && parsed.data?.challenge) {
        setChallenge(parsed.data.challenge);
        onChangeRef.current({
          challengeToken: parsed.data.challenge.token,
          challengeAnswer: '',
        });
      } else {
        setChallenge(null);
        setChallengeError(
          parsed.error || 'تعذّر تحميل سؤال التحقق البشري. اضغط New للمحاولة.'
        );
      }
    } catch {
      setChallenge(null);
      setChallengeError('تعذّر الاتصال بالخادم لتحميل التحقق البشري.');
    }
  }, []);

  useEffect(() => {
    if (isCloudflare) return;
    void loadChallenge();
  }, [isCloudflare, refreshSignal, loadChallenge]);

  useEffect(() => {
    if (!isCloudflare || !config?.turnstileSiteKey || !turnstileRef.current) {
      return;
    }

    let cancelled = false;
    setTurnstileError(null);
    onChangeRef.current({});

    const safeRemoveWidget = () => {
      if (widgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // ignore cleanup failure if node was already detached
        }
      }
      widgetIdRef.current = null;
    };

    const activateFallback = (msg: string) => {
      if (!cancelled) {
        setTurnstileError(msg);
        setFallbackToMath(true);
      }
    };

    const renderWidget = () => {
      if (cancelled || !window.turnstile || !turnstileRef.current) return;
      try {
        safeRemoveWidget();
        turnstileRef.current.innerHTML = '';
        widgetIdRef.current = window.turnstile.render(turnstileRef.current, {
          sitekey: config.turnstileSiteKey!,
          theme: 'dark',
          callback: (token) => {
            if (!cancelled) {
              setTurnstileError(null);
              onChangeRef.current({ turnstileToken: token });
            }
          },
          'expired-callback': () => {
            if (!cancelled) {
              onChangeRef.current({});
            }
          },
          'timeout-callback': () => {
            activateFallback('انتهت مهلة Cloudflare Turnstile، تم التحويل للتحقق البديل.');
          },
          'error-callback': (errCode) => {
            activateFallback(
              `تعذّر Cloudflare Turnstile${errCode ? ` (${errCode})` : ''}، تم التحويل للتحقق البديل.`
            );
          },
        });
      } catch {
        activateFallback('تعذّر تشغيل أداة Turnstile، تم التحويل للتحقق البديل.');
      }
    };

    if (window.turnstile) {
      renderWidget();
      return () => {
        cancelled = true;
        safeRemoveWidget();
      };
    }

    const loadTimer = window.setTimeout(() => {
      if (!cancelled && !window.turnstile) {
        activateFallback('تعذّر تحميل Cloudflare Turnstile، تم التحويل للتحقق البديل.');
      }
    }, 6000);

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="challenges.cloudflare.com/turnstile"]'
    );

    const handleScriptError = () => {
      activateFallback(
        'تعذّر تحميل Cloudflare Turnstile، تم التحويل تلقائياً إلى السؤال الحسابي.'
      );
    };

    if (!existing) {
      const script = document.createElement('script');
      script.src =
        'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.crossOrigin = 'anonymous';
      script.onload = renderWidget;
      script.onerror = handleScriptError;
      document.head.appendChild(script);
    } else {
      existing.addEventListener('load', renderWidget);
      existing.addEventListener('error', handleScriptError);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(loadTimer);
      if (existing) {
        existing.removeEventListener('load', renderWidget);
        existing.removeEventListener('error', handleScriptError);
      }
      safeRemoveWidget();
    };
  }, [isCloudflare, config?.turnstileSiteKey, refreshSignal]);

  if (isCloudflare) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#06090D] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs text-[#94A3B8]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#18B982]" />
            <span>Cloudflare Turnstile Verification</span>
          </span>
          {turnstileError && (
            <button
              type="button"
              onClick={() => {
                setTurnstileError(null);
                if (widgetIdRef.current && window.turnstile) {
                  try {
                    window.turnstile.reset(widgetIdRef.current);
                  } catch {
                    // ignore
                  }
                }
              }}
              className="inline-flex items-center gap-1 text-[#22D3EE] hover:text-[#18B982] cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
        </div>
        <div ref={turnstileRef} />
        {turnstileError && (
          <div className="flex items-start gap-1.5 text-[11px] text-amber-300">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{turnstileError}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#06090D] p-3.5 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[#94A3B8]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#18B982]" />
          <span>Human Verification (Server-Verified)</span>
        </span>
        <button
          type="button"
          onClick={() => void loadChallenge()}
          className="inline-flex items-center gap-1 text-[#22D3EE] hover:text-[#18B982] cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" />
          <span>New</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <span className="font-mono-tabular text-xs font-semibold text-[#F8FAFC] whitespace-nowrap">
          {challenge?.prompt || challengeError || 'Loading challenge...'}
        </span>
        <input
          type="text"
          inputMode="numeric"
          required={required}
          value={answer}
          onChange={(e) => {
            const val = e.target.value.replace(/[^\d-]/g, '');
            setAnswer(val);
            onChangeRef.current({
              challengeToken: challenge?.token,
              challengeAnswer: val,
            });
          }}
          placeholder="Answer"
          className="w-24 rounded-lg border border-white/15 bg-[#111820] px-3 py-1.5 text-xs font-mono-tabular text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
        />
      </div>
    </div>
  );
}
