import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import { DeveloperHackerBackdrop } from './DeveloperHackerBackdrop.tsx';

export interface DeveloperGateStatusPayload {
  ok: boolean;
  enabled: boolean;
  disabledBehavior?: 'locked' | 'open';
  lockedClosed?: boolean;
  configured: boolean;
  expired: boolean;
  revoked: boolean;
  consumed: boolean;
  authenticated: boolean;
  usageMode: 'multi' | 'single';
  expiresAt: string | null;
  sessionTtlMinutes: number;
  maxAttempts: number;
  lockoutMinutes: number;
}

export const DEV_GATE_SESSION_STORAGE_KEY = 'krypton_dev_gate_token';

interface DeveloperGateScreenProps {
  lang: SupportedLanguage;
  status: DeveloperGateStatusPayload | null;
  onAuthenticated: (payload?: { expiresInSeconds?: number; gateToken?: string }) => void;
  onBackHome: () => void;
  onRefreshStatus: () => void;
}

export const DeveloperGateScreen: React.FC<DeveloperGateScreenProps> = ({
  lang,
  status,
  onAuthenticated,
  onBackHome,
  onRefreshStatus,
}) => {
  const isAr = lang === 'ar';
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [retryCountdown, setRetryCountdown] = useState<number>(0);

  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdown]);

  const gateBlockedReason = (() => {
    if (!status) return null;
    if (status.lockedClosed) {
      return isAr
        ? 'بوابة المطورين مقفلة مؤقتاً (Fail-Closed). يجب على المشرف الأعلى إعادة تفعيل البوابة أو تغيير سلوك التعطيل إلى مفتوح.'
        : 'Developer Portal is locked closed (fail-closed). Super Admin must re-enable the gate or explicitly allow open access.';
    }
    if (!status.configured) {
      return status.revoked
        ? isAr
          ? 'تم إلغاء كود الدخول من قِبل المشرف الأعلى. يرجى التواصل مع الإدارة لإصدار كود جديد.'
          : 'The Developer Access Code has been revoked by Super Admin.'
        : isAr
        ? 'لم يتم تعيين كود دخول لبوابة المطورين بعد. يمكن للمشرف الأعلى إعداده من لوحة الأمان.'
        : 'No Developer Access Code has been configured yet. Super Admin can generate one in Security Center.';
    }
    if (status.expired) {
      return isAr
        ? 'انتهت صلاحية كود الدخول الحالي. يرجى طلب كود محدث من المشرف الأعلى.'
        : 'This Developer Access Code has expired.';
    }
    if (status.consumed) {
      return isAr
        ? 'تم استخدام هذا الكود (أحادي الاستخدام) مسبقاً.'
        : 'This single-use access code has already been consumed.';
    }
    return null;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim();
    if (!clean || submitting || retryCountdown > 0) return;
    setSubmitting(true);
    setError(null);
    setRemainingAttempts(null);
    try {
      const res = await fetch(apiUrl('/api/developer/gate/authenticate'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean }),
      });
      const { data } = await readJsonSafe<{
        ok?: boolean;
        authenticated?: boolean;
        expiresInSeconds?: number;
        gateToken?: string;
        error?: string;
        errorCode?: string;
        retryAfterSec?: number;
        remainingAttempts?: number;
      }>(res);
      if (res.ok && data?.authenticated) {
        if (data.gateToken && typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem(DEV_GATE_SESSION_STORAGE_KEY, data.gateToken);
          } catch {
            // ignore storage errors
          }
        }
        setCode('');
        onAuthenticated({
          expiresInSeconds: data.expiresInSeconds,
          gateToken: data.gateToken,
        });
        return;
      }
      if (typeof data?.retryAfterSec === 'number' && data.retryAfterSec > 0) {
        setRetryCountdown(data.retryAfterSec);
      }
      if (typeof data?.remainingAttempts === 'number') {
        setRemainingAttempts(data.remainingAttempts);
      }
      if (
        data?.errorCode === 'DEV_GATE_CODE_EXPIRED' ||
        data?.errorCode === 'DEV_GATE_CODE_REVOKED' ||
        data?.errorCode === 'DEV_GATE_CODE_CONSUMED' ||
        data?.errorCode === 'DEV_GATE_NOT_CONFIGURED' ||
        data?.errorCode === 'DEV_GATE_DISABLED_LOCKED'
      ) {
        onRefreshStatus();
      }
      setError(
        data?.error ||
          (isAr ? 'كود الدخول غير صحيح. تم رفض المصادقة.' : 'Invalid Developer Access Code.')
      );
    } catch {
      setError(isAr ? 'تعذر الاتصال بخادم المصادقة.' : 'Unable to reach authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const disabledInput = submitting || retryCountdown > 0 || Boolean(gateBlockedReason);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="relative min-h-[calc(100vh-4rem)] w-full flex items-center justify-center px-4 py-12 bg-[#030504] text-[#E6FFF2] overflow-hidden"
    >
      <DeveloperHackerBackdrop />

      <div className="relative z-10 w-full max-w-lg">
        {/* Top Terminal Breadcrumb */}
        <div className="mb-3 flex items-center justify-between font-mono text-[11px] text-[#6AA885]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#FF6B00] animate-pulse" />
            <span>KRYPTON://DEV-PORTAL/AUTH</span>
          </span>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 text-[#82BDA0] hover:text-[#00FF87] transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isAr ? 'العودة' : 'EXIT'}</span>
          </button>
        </div>

        {/* HUD Card with corner brackets */}
        <div className="relative rounded-xl border border-[#00FF87]/35 bg-[#050907]/92 backdrop-blur-md p-6 sm:p-8 shadow-[0_0_60px_rgba(0,255,135,0.08)]">
          {/* Corner Brackets */}
          <span className="pointer-events-none absolute -top-px -left-px h-4 w-4 border-t-2 border-l-2 border-[#00FF87]" />
          <span className="pointer-events-none absolute -top-px -right-px h-4 w-4 border-t-2 border-r-2 border-[#FF6B00]" />
          <span className="pointer-events-none absolute -bottom-px -left-px h-4 w-4 border-b-2 border-l-2 border-[#FF6B00]" />
          <span className="pointer-events-none absolute -bottom-px -right-px h-4 w-4 border-b-2 border-r-2 border-[#00FF87]" />

          {/* Header */}
          <div className="flex items-start gap-3.5 border-b border-[#00FF87]/15 pb-5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 text-[#00FF87]">
              <Terminal className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#FF8C33]">
                {isAr ? 'بوابة وصول مقيّدة' : 'RESTRICTED ACCESS NODE'}
              </div>
              <h1 className="dev-hacker-glitch mt-0.5 font-mono text-xl sm:text-2xl font-bold tracking-tight text-[#00FF87]">
                DEVELOPER_AUTH
                <span className="dev-hacker-caret text-[#FF6B00]">_</span>
              </h1>
              <p className="mt-1 text-xs text-[#91C4A9]">
                {isAr
                  ? 'أدخل كود الدخول الخاص بالمطورين لفتح لوحة API والمختبر المباشر.'
                  : 'Enter your Developer Access Code to unlock the API Gateway console and live tester.'}
              </p>
            </div>
          </div>

          {/* Security Telemetry Line */}
          <div
            dir="ltr"
            className="mt-4 grid grid-cols-3 gap-2 font-mono text-[10px] text-[#6AA885]"
          >
            <div className="rounded border border-[#00FF87]/15 bg-[#030604] px-2.5 py-1.5">
              <div className="text-[#4D7561]">CIPHER</div>
              <div className="text-[#E6FFF2]">SCRYPT</div>
            </div>
            <div className="rounded border border-[#00FF87]/15 bg-[#030604] px-2.5 py-1.5">
              <div className="text-[#4D7561]">SESSION</div>
              <div className="text-[#E6FFF2]">HTTPONLY</div>
            </div>
            <div className="rounded border border-[#00FF87]/15 bg-[#030604] px-2.5 py-1.5">
              <div className="text-[#4D7561]">STATUS</div>
              <div className={gateBlockedReason ? 'text-[#FF4757]' : 'text-[#FF8C33]'}>
                {gateBlockedReason ? 'LOCKED' : 'SEALED'}
              </div>
            </div>
          </div>

          {/* Gate Unavailable / Expired / Revoked Banner */}
          {gateBlockedReason && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FF6B00]/45 bg-[#FF6B00]/10 px-3.5 py-3 text-xs text-[#FFD1B0]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FF8C33] mt-0.5" />
              <span>{gateBlockedReason}</span>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#FF4757]/50 bg-[#FF4757]/10 px-3.5 py-2.5 text-xs text-[#FF9BA3]">
              <Lock className="h-4 w-4 shrink-0 text-[#FF4757] mt-0.5" />
              <div className="space-y-0.5">
                <div>{error}</div>
                {retryCountdown > 0 && (
                  <div className="font-mono text-[11px] text-[#FFCBD0] tabular-nums">
                    {isAr
                      ? `إعادة المحاولة متاحة خلال ${retryCountdown} ثانية`
                      : `Retry available in ${retryCountdown}s`}
                  </div>
                )}
                {remainingAttempts !== null && remainingAttempts >= 0 && retryCountdown === 0 && (
                  <div className="font-mono text-[11px] text-[#FFCBD0] tabular-nums">
                    {isAr
                      ? `المحاولات المتبقية قبل القفل المؤقت: ${remainingAttempts}`
                      : `Attempts remaining before lockout: ${remainingAttempts}`}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#82BDA0]">
                {isAr ? 'كود دخول المطورين' : 'Developer Access Code'}
              </span>
              <div className="relative">
                <span
                  dir="ltr"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#00FF87]"
                >
                  &gt;
                </span>
                <input
                  type={showCode ? 'text' : 'password'}
                  dir="ltr"
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={code}
                  disabled={disabledInput}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="KRP-XXXX-XXXX-XXXX"
                  className="w-full min-h-[46px] rounded-lg border border-[#00FF87]/35 bg-[#030604] pl-8 pr-10 font-mono text-sm tracking-widest text-[#00FF87] placeholder:text-[#335443] focus:border-[#00FF87] focus:outline-none focus:ring-2 focus:ring-[#00FF87]/20 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6AA885] hover:text-[#00FF87] cursor-pointer"
                  aria-label="Toggle access code visibility"
                >
                  {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={disabledInput || !code.trim()}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#FF6B00]/70 bg-gradient-to-r from-[#FF6B00] to-[#FF8C33] px-4 py-2.5 font-mono text-xs sm:text-sm font-black tracking-widest text-[#030504] hover:brightness-110 disabled:opacity-45 cursor-pointer transition-all"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
              <span>
                {submitting
                  ? isAr
                    ? 'جاري التحقق...'
                    : 'VERIFYING...'
                  : 'AUTHENTICATE'}
              </span>
            </button>
          </form>

          {/* Footer note */}
          <div className="mt-5 flex items-center justify-between border-t border-[#00FF87]/10 pt-3 font-mono text-[10px] text-[#4D7561]">
            <span>{isAr ? 'تحقق فعلي من الخادم فقط' : 'SERVER-ENFORCED GATE'}</span>
            <span>NO ADMIN ESCALATION</span>
          </div>
        </div>
      </div>
    </div>
  );
};
