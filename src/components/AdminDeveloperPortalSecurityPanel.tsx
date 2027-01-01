import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Unlock,
} from 'lucide-react';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface AttemptLog {
  id: string;
  timestamp: string;
  ipMasked: string;
  userId: string | null;
  email: string | null;
  ok: boolean;
  reason: string;
}

interface ApiAccessPolicy {
  mode: 'api_key_required' | 'open';
  globalIpRateLimitEnabled: boolean;
  globalIpRateLimitMax: number;
  globalIpRateLimitWindowSec: number;
}

interface DeveloperPortalSecurityOverview {
  enabled: boolean;
  disabledBehavior: 'locked' | 'open';
  configured: boolean;
  canRevealCode?: boolean;
  expired: boolean;
  revoked: boolean;
  consumed: boolean;
  usageMode: 'multi' | 'single';
  codeSetAt: string | null;
  codeUpdatedBy: string | null;
  singleUseConsumedAt: string | null;
  usedCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  maxAttempts: number;
  lockoutMinutes: number;
  sessionTtlMinutes: number;
  sessionVersion: number;
  apiAccessPolicy: ApiAccessPolicy;
  successfulAttempts: number;
  failedAttempts: number;
  activeLockouts: number;
  attempts: AttemptLog[];
  updatedAt: string;
}

interface Props {
  authToken: string | null;
  lang: SupportedLanguage;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const AdminDeveloperPortalSecurityPanel: React.FC<Props> = ({ authToken, lang }) => {
  const isAr = lang === 'ar';
  const [data, setData] = useState<DeveloperPortalSecurityOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [currentCode, setCurrentCode] = useState<string | null>(null);
  const [currentCodeVisible, setCurrentCodeVisible] = useState(false);
  const [currentCodeCopied, setCurrentCodeCopied] = useState(false);
  const [pendingReplaceAction, setPendingReplaceAction] = useState<
    | { kind: 'generate' }
    | { kind: 'custom'; code: string }
    | null
  >(null);

  const [disabledBehavior, setDisabledBehavior] = useState<'locked' | 'open'>('locked');
  const [usageMode, setUsageMode] = useState<'multi' | 'single'>('multi');
  const [expiresAtInput, setExpiresAtInput] = useState('');
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [lockoutMinutes, setLockoutMinutes] = useState(15);
  const [sessionTtlMinutes, setSessionTtlMinutes] = useState(120);

  const [apiMode, setApiMode] = useState<'api_key_required' | 'open'>('api_key_required');
  const [globalIpLimitEnabled, setGlobalIpLimitEnabled] = useState(true);
  const [globalIpLimitMax, setGlobalIpLimitMax] = useState(120);
  const [globalIpLimitWindowSec, setGlobalIpLimitWindowSec] = useState(60);

  const [customCode, setCustomCode] = useState('');
  const [showCustomCode, setShowCustomCode] = useState(false);

  useEffect(() => {
    return () => {
      setCurrentCode(null);
      setRevealedCode(null);
    };
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  const applyServerState = useCallback((sec: DeveloperPortalSecurityOverview) => {
    setData(sec);
    setDisabledBehavior(sec.disabledBehavior === 'open' ? 'open' : 'locked');
    setUsageMode(sec.usageMode);
    setExpiresAtInput(toDatetimeLocalValue(sec.expiresAt));
    setMaxAttempts(sec.maxAttempts);
    setLockoutMinutes(sec.lockoutMinutes);
    setSessionTtlMinutes(sec.sessionTtlMinutes);
    if (sec.apiAccessPolicy) {
      setApiMode(sec.apiAccessPolicy.mode === 'open' ? 'open' : 'api_key_required');
      setGlobalIpLimitEnabled(Boolean(sec.apiAccessPolicy.globalIpRateLimitEnabled));
      setGlobalIpLimitMax(sec.apiAccessPolicy.globalIpRateLimitMax || 120);
      setGlobalIpLimitWindowSec(sec.apiAccessPolicy.globalIpRateLimitWindowSec || 60);
    }
  }, []);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/security/developer-portal', {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || (isAr ? 'تعذر تحميل إعدادات بوابة المطورين.' : 'Failed to load Developer Portal Security settings.'));
        return;
      }
      if (json.security) {
        applyServerState(json.security);
      }
    } catch {
      setError(isAr ? 'خطأ في الاتصال بالخادم.' : 'Network error loading security settings.');
    } finally {
      setLoading(false);
    }
  }, [applyServerState, authToken, isAr]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const runAction = async (
    key: string,
    url: string,
    method: 'PATCH' | 'POST',
    body?: Record<string, unknown>,
    successMsg?: string
  ) => {
    setBusy(key);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        credentials: 'include',
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || (isAr ? 'فشل تنفيذ العملية.' : 'Action failed.'));
        return null;
      }
      if (json.security) {
        applyServerState(json.security);
      }
      if (successMsg) setNotice(successMsg);
      return json;
    } catch {
      setError(isAr ? 'تعذر الاتصال بالخادم.' : 'Network error while updating settings.');
      return null;
    } finally {
      setBusy(null);
    }
  };

  const handleToggleEnabled = async () => {
    if (!data) return;
    await runAction(
      'toggle',
      '/api/admin/security/developer-portal',
      'PATCH',
      { enabled: !data.enabled },
      !data.enabled
        ? isAr
          ? 'تم تفعيل بوابة الدخول الخاصة بالمطورين.'
          : 'Developer Portal gate enabled.'
        : isAr
        ? 'تم تعطيل بوابة الدخول الخاصة بالمطورين.'
        : 'Developer Portal gate disabled.'
    );
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const expiresAtIso = expiresAtInput ? new Date(expiresAtInput).toISOString() : null;
    await runAction(
      'save',
      '/api/admin/security/developer-portal',
      'PATCH',
      {
        disabledBehavior,
        usageMode,
        expiresAt: expiresAtIso,
        maxAttempts: Math.max(1, Math.min(50, Math.floor(Number(maxAttempts) || 5))),
        lockoutMinutes: Math.max(1, Math.min(180, Math.floor(Number(lockoutMinutes) || 15))),
        sessionTtlMinutes: Math.max(5, Math.min(1440, Math.floor(Number(sessionTtlMinutes) || 120))),
      },
      isAr ? 'تم حفظ سياسات حماية بوابة المطورين.' : 'Developer Portal security policy saved.'
    );
  };

  const handleSaveApiPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      'api-policy',
      '/api/admin/security/developer-portal',
      'PATCH',
      {
        apiAccessPolicy: {
          mode: apiMode,
          globalIpRateLimitEnabled: globalIpLimitEnabled,
          globalIpRateLimitMax: Math.max(5, Math.min(10000, Math.floor(Number(globalIpLimitMax) || 120))),
          globalIpRateLimitWindowSec: Math.max(10, Math.min(3600, Math.floor(Number(globalIpLimitWindowSec) || 60))),
        },
      },
      isAr
        ? 'تم تحديث سياسة الوصول العام للـ API وحدود الطلبات حسب IP.'
        : 'Public API access policy and global IP rate limit updated.'
    );
  };

  const executeGenerateCode = async () => {
    const expiresAtIso = expiresAtInput ? new Date(expiresAtInput).toISOString() : null;
    const json = await runAction(
      'generate',
      '/api/admin/security/developer-portal/code/generate',
      'POST',
      { usageMode, expiresAt: expiresAtIso },
      isAr
        ? 'تم توليد كود دخول جديد وإبطال جميع جلسات المطورين السابقة فوراً.'
        : 'Generated new access code and revoked all previous developer sessions.'
    );
    if (json?.accessCode) {
      setRevealedCode(String(json.accessCode));
      setCurrentCode(null);
      setCurrentCodeVisible(false);
      setCopied(false);
    }
  };

  const handleGenerateCode = async () => {
    if (data?.configured) {
      setPendingReplaceAction({ kind: 'generate' });
      return;
    }
    await executeGenerateCode();
  };

  const executeSetCustomCode = async (clean: string) => {
    const expiresAtIso = expiresAtInput ? new Date(expiresAtInput).toISOString() : null;
    const json = await runAction(
      'custom',
      '/api/admin/security/developer-portal/code/set',
      'POST',
      { code: clean, usageMode, expiresAt: expiresAtIso },
      isAr
        ? 'تم تحديث الكود وتشفيره وإبطال الجلسات السابقة.'
        : 'Access code updated, encrypted, and previous sessions revoked.'
    );
    if (json?.ok) {
      setCustomCode('');
      setRevealedCode(null);
      setCurrentCode(null);
      setCurrentCodeVisible(false);
    }
  };

  const handleSetCustomCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customCode.trim();
    if (clean.length < 6) {
      setError(isAr ? 'يجب أن يكون الكود 6 أحرف على الأقل.' : 'Access code must be at least 6 characters.');
      return;
    }
    if (data?.configured) {
      setPendingReplaceAction({ kind: 'custom', code: clean });
      return;
    }
    await executeSetCustomCode(clean);
  };

  const handleConfirmPendingReplace = async () => {
    const pending = pendingReplaceAction;
    if (!pending) return;
    setPendingReplaceAction(null);
    if (pending.kind === 'generate') {
      await executeGenerateCode();
    } else {
      await executeSetCustomCode(pending.code);
    }
  };

  const handleRevokeCode = async () => {
    setRevealedCode(null);
    setCurrentCode(null);
    setCurrentCodeVisible(false);
    setPendingReplaceAction(null);
    await runAction(
      'revoke-code',
      '/api/admin/security/developer-portal/code/revoke',
      'POST',
      undefined,
      isAr
        ? 'تم إلغاء الكود الحالي وإبطال جميع الجلسات النشطة.'
        : 'Current access code revoked and all active sessions invalidated.'
    );
  };

  const handleRevokeSessions = async () => {
    await runAction(
      'revoke-sessions',
      '/api/admin/security/developer-portal/sessions/revoke',
      'POST',
      undefined,
      isAr
        ? 'تم إبطال جميع جلسات بوابة المطورين النشطة فوراً.'
        : 'All active developer portal sessions have been revoked.'
    );
  };

  const handleCopyRevealed = async () => {
    if (!revealedCode) return;
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const fetchRevealCurrentCode = useCallback(async (): Promise<string | null> => {
    setBusy('reveal-current');
    setError(null);
    try {
      const res = await fetch('/api/admin/security/developer-portal/code/reveal', {
        method: 'GET',
        cache: 'no-store',
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.accessCode) {
        const msg =
          json?.errorCode === 'LEGACY_HASH_ONLY'
            ? isAr
              ? 'الكود الحالي مخزن بصيغة هاش فقط (إصدار قديم). أنشئ أو حدّث الكود لتفعيل العرض والنسخ المشفّر.'
              : 'Current code is legacy hash-only. Set or generate a new code to enable encrypted reveal & copy.'
            : json?.error || (isAr ? 'تعذر استرجاع كود الوصول الحالي.' : 'Unable to retrieve current access code.');
        setError(msg);
        return null;
      }
      return String(json.accessCode);
    } catch {
      setError(isAr ? 'خطأ في الاتصال بالخادم أثناء كشف الكود.' : 'Network error revealing access code.');
      return null;
    } finally {
      setBusy(null);
    }
  }, [authToken, isAr]);

  const handleToggleCurrentCodeVisibility = async () => {
    if (currentCodeVisible) {
      setCurrentCodeVisible(false);
      setCurrentCode(null);
      return;
    }
    const code = await fetchRevealCurrentCode();
    if (code) {
      setCurrentCode(code);
      setCurrentCodeVisible(true);
    }
  };

  const handleCopyCurrentCode = async () => {
    const code = currentCode || (await fetchRevealCurrentCode());
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCurrentCodeCopied(true);
      setTimeout(() => setCurrentCodeCopied(false), 1800);
    } catch {
      setError(isAr ? 'تعذر النسخ إلى الحافظة.' : 'Clipboard copy failed.');
    }
  };

  const statusLabel = (() => {
    if (!data) return { text: '...', tone: 'text-[#94A3B8] border-white/10 bg-white/5' };
    if (!data.enabled)
      return data.disabledBehavior === 'open'
        ? {
            text: isAr ? 'مفتوح بدون كود (بأمر المشرف)' : 'Open Access (Admin Override)',
            tone: 'text-[#FFB347] border-[#FFB347]/40 bg-[#FFB347]/10',
          }
        : {
            text: isAr ? 'معطلة — مقفل (Fail-Closed)' : 'Disabled — Locked Closed',
            tone: 'text-[#FF4757] border-[#FF4757]/35 bg-[#FF4757]/10',
          };
    if (!data.configured)
      return {
        text: data.revoked
          ? isAr
            ? 'الكود ملغى (مقفل)'
            : 'Code Revoked (Locked)'
          : isAr
          ? 'غير مهيأ (مقفل)'
          : 'No Code Set (Locked)',
        tone: 'text-[#FFB347] border-[#FFB347]/30 bg-[#FFB347]/10',
      };
    if (data.expired)
      return {
        text: isAr ? 'منتهي الصلاحية' : 'Code Expired',
        tone: 'text-[#FF4757] border-[#FF4757]/30 bg-[#FF4757]/10',
      };
    if (data.consumed)
      return {
        text: isAr ? 'تم استهلاكه (مرة واحدة)' : 'Single-Use Consumed',
        tone: 'text-[#FF4757] border-[#FF4757]/30 bg-[#FF4757]/10',
      };
    return {
      text: isAr ? 'محمي ومفعّل' : 'Protected & Active',
      tone: 'text-[#00FF87] border-[#00FF87]/30 bg-[#00FF87]/10',
    };
  })();

  return (
    <section
      dir={isAr ? 'rtl' : 'ltr'}
      className="rounded-2xl border border-[#FF6B00]/25 bg-[#0C1120] p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00FF87]/30 bg-[#00FF87]/10 text-[#00FF87]">
            <Terminal className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
                Developer Portal Access Control
              </h4>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${statusLabel.tone}`}
              >
                {data?.enabled ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                {statusLabel.text}
              </span>
            </div>
            <p className="text-xs text-[#94A3B8]">
              {isAr
                ? 'إدارة كود الوصول لبوابة المطورين /developers (تشفير AES-256-GCM + scrypt + HttpOnly Cookie — حصري للمشرف الأعلى).'
                : 'Manage /developers access gate code (AES-256-GCM + scrypt + HttpOnly session — Super Admin only).'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading || Boolean(busy)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-white/25 hover:text-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleEnabled()}
            disabled={!data || Boolean(busy)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              data?.enabled
                ? 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#00FF87] hover:bg-[#00FF87]/20'
                : 'border-[#FF6B00]/40 bg-[#FF6B00]/15 text-[#FF8C33] hover:bg-[#FF6B00]/25'
            }`}
          >
            {data?.enabled ? <ShieldCheck className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
            {data?.enabled
              ? isAr
                ? 'تعطيل البوابة'
                : 'Disable Gate'
              : isAr
              ? 'تفعيل البوابة'
              : 'Enable Gate'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-3 py-2 text-xs text-[#FF8C96]">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-[#00FF87]/35 bg-[#00FF87]/10 px-3 py-2 text-xs text-[#00FF87]">
          {notice}
        </div>
      )}

      {/* Newly Generated Code Callout */}
      {revealedCode && (
        <div className="rounded-xl border border-[#00FF87]/45 bg-[#00FF87]/10 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#00FF87]">
              {isAr
                ? 'تم إصدار كود الوصول الجديد بنجاح وحُفظ مشفّراً في القاعدة:'
                : 'New access code generated and saved encrypted in storage:'}
            </span>
            <button
              type="button"
              onClick={() => setRevealedCode(null)}
              className="text-[11px] text-[#94A3B8] hover:text-white"
            >
              {isAr ? 'إخفاء' : 'Dismiss'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code
              dir="ltr"
              data-allow-copy="true"
              className="flex-1 min-w-[200px] rounded-lg border border-[#00FF87]/35 bg-[#050806] px-3 py-2 font-mono text-sm font-bold tracking-wider text-[#00FF87] select-all"
            >
              {revealedCode}
            </code>
            <button
              type="button"
              data-copy-btn="true"
              onClick={() => void handleCopyRevealed()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87] px-3.5 py-2 text-xs font-bold text-[#050806] hover:bg-[#33FF9F]"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
            </button>
          </div>
        </div>
      )}

      {/* Summary metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
            {isAr ? 'دخول ناجح' : 'Success Logins'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[#00FF87] tabular-nums">
            {data?.successfulAttempts ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
            {isAr ? 'محاولات فاشلة' : 'Failed Logins'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[#FF4757] tabular-nums">
            {data?.failedAttempts ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
            {isAr ? 'مرات الاستخدام' : 'Code Uses'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[#FF8C33] tabular-nums">
            {data?.usedCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
          <div className="text-[10px] uppercase tracking-wider text-[#64748B]">
            {isAr ? 'إصدار الجلسات' : 'Session Epoch'}
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-[#F8FAFC] tabular-nums">
            v{data?.sessionVersion ?? 1}
          </div>
        </div>
      </div>

      {/* Policy + Code Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* Policy Form */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h5 className="font-mono text-xs font-bold text-[#F8FAFC]">
              {isAr ? 'سياسة الكود والحماية' : 'Gate Policy & Lockout'}
            </h5>
            <span className="font-mono text-[10px] text-[#64748B]">
              {data?.activeLockouts ?? 0} {isAr ? 'IP محظور حالياً' : 'locked IPs'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'نمط الاستخدام' : 'Usage Mode'}</span>
              <select
                value={usageMode}
                onChange={(e) => setUsageMode(e.target.value === 'single' ? 'single' : 'multi')}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC]"
              >
                <option value="multi">{isAr ? 'متعدد الاستخدام' : 'Multi-Use'}</option>
                <option value="single">{isAr ? 'استخدام واحد فقط' : 'Single-Use'}</option>
              </select>
            </label>

            <label className="space-y-1 text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'تاريخ الانتهاء (اختياري)' : 'Expiration (optional)'}</span>
              <input
                type="datetime-local"
                dir="ltr"
                value={expiresAtInput}
                onChange={(e) => setExpiresAtInput(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC]"
              />
            </label>

            <label className="space-y-1 text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'الحد الأقصى للمحاولات الفاشلة' : 'Max Failed Attempts'}</span>
              <input
                type="number"
                min={1}
                max={50}
                value={maxAttempts}
                onChange={(e) => setMaxAttempts(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>

            <label className="space-y-1 text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'مدة القفل (دقيقة)' : 'Lockout (minutes)'}</span>
              <input
                type="number"
                min={1}
                max={180}
                value={lockoutMinutes}
                onChange={(e) => setLockoutMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>

            <label className="col-span-2 space-y-1 text-[11px] text-[#94A3B8]">
              <span>
                {isAr
                  ? 'السلوك عند تعطيل البوابة (Fail-Closed افتراضياً)'
                  : 'Behavior When Gate Is Disabled (Fail-Closed Default)'}
              </span>
              <select
                value={disabledBehavior}
                onChange={(e) => setDisabledBehavior(e.target.value === 'open' ? 'open' : 'locked')}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC]"
              >
                <option value="locked">
                  {isAr ? 'مقفل للجميع (آمن - موصى به)' : 'Locked Closed (Fail-Closed — Recommended)'}
                </option>
                <option value="open">
                  {isAr ? 'فتح /developers بدون كود (تحذير)' : 'Open Without Code (Explicit Override)'}
                </option>
              </select>
            </label>

            <label className="col-span-2 space-y-1 text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'مدة صلاحية جلسة البوابة (دقيقة)' : 'Portal Session TTL (minutes)'}</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={sessionTtlMinutes}
                onChange={(e) => setSessionTtlMinutes(Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="rounded-lg bg-[#FF6B00] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#FF8C33] disabled:opacity-50"
            >
              {busy === 'save'
                ? isAr
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : isAr
                ? 'حفظ السياسات'
                : 'Save Policy'}
            </button>
            {expiresAtInput && (
              <button
                type="button"
                onClick={() => setExpiresAtInput('')}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-[#94A3B8] hover:text-white"
              >
                {isAr ? 'مسح تاريخ الانتهاء' : 'Clear Expiry'}
              </button>
            )}
          </div>
        </form>

        {/* Code Rotation & Session Controls */}
        <div className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-3">
          <h5 className="font-mono text-xs font-bold text-[#F8FAFC]">
            {isAr ? 'إدارة كود الدخول والجلسات' : 'Access Code & Session Control'}
          </h5>

          {/* Current Stored Access Code (Show/Hide & Copy for Authorized Super Admin) */}
          <div className="rounded-xl border border-white/10 bg-[#0C1120] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#CBD5E1]">
                {isAr ? 'كود الوصول الحالي' : 'Current Access Code'}
              </span>
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                  data?.configured
                    ? 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#00FF87]'
                    : 'border-white/15 bg-white/5 text-[#94A3B8]'
                }`}
              >
                {data?.configured
                  ? isAr
                    ? 'مُعيّن ومحفوظ'
                    : 'Configured'
                  : isAr
                  ? 'غير مُعيّن'
                  : 'Not Set'}
              </span>
            </div>

            {data?.configured ? (
              <div className="flex flex-wrap items-center gap-2">
                <code
                  dir="ltr"
                  data-allow-copy={currentCodeVisible && currentCode ? 'true' : undefined}
                  className={`flex-1 min-w-[160px] rounded-lg border border-white/10 bg-[#05080F] px-3 py-2 font-mono text-xs tracking-wider ${
                    currentCodeVisible && currentCode
                      ? 'text-[#00FF87] select-all'
                      : 'text-[#64748B] select-none'
                  }`}
                >
                  {currentCodeVisible && currentCode ? currentCode : '••••••••••••••••'}
                </code>
                <button
                  type="button"
                  onClick={() => void handleToggleCurrentCodeVisibility()}
                  disabled={Boolean(busy)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#CBD5E1] hover:border-white/30 hover:text-white disabled:opacity-50"
                >
                  {currentCodeVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {currentCodeVisible ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'إظهار' : 'Show'}
                </button>
                <button
                  type="button"
                  data-copy-btn="true"
                  onClick={() => void handleCopyCurrentCode()}
                  disabled={Boolean(busy) || data.canRevealCode === false}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50"
                >
                  {currentCodeCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {currentCodeCopied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-[#64748B]">
                {isAr
                  ? 'لا يوجد كود وصول مفعّل حالياً. قم بتوليد كود جديد أو إدخال كود مخصص.'
                  : 'No active access code is set. Generate a strong code or enter a custom code below.'}
              </p>
            )}

            {data?.configured && data.canRevealCode === false && (
              <p className="text-[10px] text-[#FFB347]">
                {isAr
                  ? 'تنبيه: هذا الكود محفوظ بصيغة هاش قديمة لا تدعم الاسترجاع؛ أنشئ أو عيّن كوداً جديداً لتفعيل الإظهار والنسخ.'
                  : 'Legacy hash-only code cannot be revealed; set or generate a new code to enable Show & Copy.'}
              </p>
            )}
          </div>

          {/* Explicit confirmation before overwriting an active access code */}
          {pendingReplaceAction && (
            <div className="rounded-xl border border-[#FFB347]/45 bg-[#FFB347]/10 p-3 space-y-2.5">
              <div className="text-xs font-bold text-[#FFB347]">
                {isAr ? 'تأكيد استبدال كود الوصول الحالي' : 'Confirm Overwriting Current Access Code'}
              </div>
              <p className="text-[11px] text-[#FDE68A] leading-relaxed">
                {pendingReplaceAction.kind === 'generate'
                  ? isAr
                    ? 'سيؤدي توليد كود جديد إلى استبدال الكود الحالي نهائياً وإبطال جميع جلسات بوابة المطورين النشطة فوراً.'
                    : 'Generating a new code will permanently overwrite the current access code and immediately invalidate all active Developer Portal sessions.'
                  : isAr
                  ? 'سيؤدي حفظ الكود المخصص الجديد إلى استبدال الكود الحالي نهائياً وإبطال جميع جلسات بوابة المطورين النشطة فوراً.'
                  : 'Saving this custom code will permanently overwrite the current access code and immediately invalidate all active Developer Portal sessions.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleConfirmPendingReplace()}
                  disabled={Boolean(busy)}
                  className="rounded-lg bg-[#FFB347] px-3 py-1.5 text-xs font-bold text-[#080B16] hover:bg-[#FFC46B] disabled:opacity-50"
                >
                  {isAr ? 'تأكيد الاستبدال' : 'Confirm Overwrite'}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingReplaceAction(null)}
                  disabled={Boolean(busy)}
                  className="rounded-lg border border-white/15 bg-[#080B16] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-white disabled:opacity-50"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGenerateCode()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87] px-3.5 py-2 text-xs font-bold text-[#050806] hover:bg-[#33FF9F] disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {busy === 'generate'
                ? isAr
                  ? 'جاري التوليد...'
                  : 'Generating...'
                : isAr
                ? 'توليد كود جديد'
                : 'Generate New Code'}
            </button>
            <button
              type="button"
              onClick={() => void handleRevokeSessions()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FFB347]/40 bg-[#FFB347]/10 px-3 py-2 text-xs font-semibold text-[#FFB347] hover:bg-[#FFB347]/20 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isAr ? 'إبطال كل الجلسات' : 'Revoke All Sessions'}
            </button>
            <button
              type="button"
              onClick={() => void handleRevokeCode()}
              disabled={Boolean(busy) || !data?.configured}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF4757]/40 bg-[#FF4757]/10 px-3 py-2 text-xs font-semibold text-[#FF8C96] hover:bg-[#FF4757]/20 disabled:opacity-50"
            >
              <Ban className="h-3.5 w-3.5" />
              {isAr ? 'إلغاء الكود' : 'Revoke Code'}
            </button>
          </div>

          <form onSubmit={handleSetCustomCode} className="space-y-2 border-t border-white/10 pt-3">
            <label className="block text-[11px] text-[#94A3B8]">
              {isAr ? 'تعيين / تغيير كود مخصص (مشفر بأمان):' : 'Set / Change Custom Code (encrypted):'}
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showCustomCode ? 'text' : 'password'}
                  dir="ltr"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                  placeholder="Min 6 characters..."
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-white/10 bg-[#0C1120] py-2 pl-3 pr-9 font-mono text-xs text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={() => setShowCustomCode((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-white"
                  aria-label="Toggle code visibility"
                >
                  {showCustomCode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={Boolean(busy) || customCode.trim().length < 6}
                className="rounded-lg border border-[#FF6B00]/40 bg-[#FF6B00]/15 px-3 py-2 text-xs font-semibold text-[#FF8C33] hover:bg-[#FF6B00]/25 disabled:opacity-50"
              >
                {isAr ? 'تحديث' : 'Rotate'}
              </button>
            </div>
          </form>

          {data?.codeSetAt && (
            <div className="text-[11px] font-mono text-[#64748B]">
              {isAr ? 'آخر تحديث:' : 'Last updated:'}{' '}
              <span className="text-[#CBD5E1]">
                {formatAlgiersDateTime(data.codeSetAt, { includeTz: true })}
              </span>
              {data.codeUpdatedBy ? ` · ${data.codeUpdatedBy}` : ''}
            </div>
          )}
        </div>
      </div>

      {/* Public API Access Policy (/api/v1/*) */}
      <form
        onSubmit={handleSaveApiPolicy}
        className="rounded-xl border border-[#FF6B00]/25 bg-[#080B16] p-3.5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="font-mono text-xs font-bold text-[#F8FAFC]">
              {isAr ? 'سياسة الوصول للـ API العام (/api/v1/*)' : 'Public API Access Policy (/api/v1/*)'}
            </h5>
            <p className="text-[11px] text-[#94A3B8]">
              {isAr
                ? 'يتحكم في اشتراط API Key للطلبات الخارجية وحد الطلبات العام لكل IP (لا يؤثر على مسارات الإدارة).'
                : 'Controls whether external /api/v1/* calls require an API key and enforces global IP rate limiting.'}
            </p>
          </div>
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${
              apiMode === 'open'
                ? 'border-[#FFB347]/40 bg-[#FFB347]/10 text-[#FFB347]'
                : 'border-[#00FF87]/35 bg-[#00FF87]/10 text-[#00FF87]'
            }`}
          >
            {apiMode === 'open'
              ? isAr
                ? 'وصول مفتوح'
                : 'OPEN ACCESS'
              : isAr
              ? 'مفتاح API إلزامي'
              : 'API KEY REQUIRED'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <label className="sm:col-span-2 space-y-1 text-[11px] text-[#94A3B8]">
            <span>{isAr ? 'وضع المصادقة' : 'Authentication Mode'}</span>
            <select
              value={apiMode}
              onChange={(e) => setApiMode(e.target.value === 'open' ? 'open' : 'api_key_required')}
              className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC]"
            >
              <option value="api_key_required">
                {isAr ? 'مفتاح API إلزامي (موصى به)' : 'API Key Required (Recommended)'}
              </option>
              <option value="open">
                {isAr ? 'مفتوح بدون مفتاح (مع حد IP)' : 'Open (Global IP Rate Limit Enforced)'}
              </option>
            </select>
          </label>

          <label className="space-y-1 text-[11px] text-[#94A3B8]">
            <span>{isAr ? 'حد الطلبات / IP' : 'Max Req / IP'}</span>
            <input
              type="number"
              min={5}
              max={10000}
              value={globalIpLimitMax}
              onChange={(e) => setGlobalIpLimitMax(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] tabular-nums"
            />
          </label>

          <label className="space-y-1 text-[11px] text-[#94A3B8]">
            <span>{isAr ? 'النافذة (ثانية)' : 'Window (sec)'}</span>
            <input
              type="number"
              min={10}
              max={3600}
              value={globalIpLimitWindowSec}
              onChange={(e) => setGlobalIpLimitWindowSec(Number(e.target.value))}
              className="w-full rounded-lg border border-white/10 bg-[#0C1120] px-2.5 py-2 font-mono text-xs text-[#F8FAFC] tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={globalIpLimitEnabled}
              onChange={(e) => setGlobalIpLimitEnabled(e.target.checked)}
              className="accent-[#00FF87]"
            />
            <span>
              {isAr
                ? 'تفعيل الحد العام للطلبات حسب عنوان IP'
                : 'Enable global IP rate limiting on /api/v1/*'}
            </span>
          </label>

          <button
            type="submit"
            disabled={Boolean(busy)}
            className="rounded-lg bg-[#FF6B00] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#FF8C33] disabled:opacity-50"
          >
            {busy === 'api-policy'
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
              ? 'حفظ سياسة الـ API'
              : 'Save API Policy'}
          </button>
        </div>
      </form>

      {/* Recent attempts log */}
      <div className="rounded-xl border border-white/10 bg-[#080B16] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
          <h5 className="font-mono text-xs font-bold text-[#F8FAFC]">
            {isAr ? 'سجل محاولات الدخول الأخيرة' : 'Recent Gate Access Attempts'}
          </h5>
          <span className="font-mono text-[10px] text-[#64748B]">
            {data?.attempts.length ?? 0} {isAr ? 'سجل' : 'events'}
          </span>
        </div>
        <div className="overflow-x-auto max-h-64">
          <table className="w-full text-left font-mono text-[11px]">
            <thead className="sticky top-0 bg-[#0C1120] text-[#64748B] border-b border-white/10">
              <tr>
                <th className="py-2 px-3">{isAr ? 'الوقت' : 'Timestamp'}</th>
                <th className="py-2 px-3">IP</th>
                <th className="py-2 px-3">{isAr ? 'الحساب' : 'User'}</th>
                <th className="py-2 px-3">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-2 px-3">{isAr ? 'السبب' : 'Reason'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {!data || data.attempts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-5 text-center text-[#64748B]">
                    {isAr ? 'لا توجد محاولات دخول مسجلة بعد.' : 'No authentication attempts logged yet.'}
                  </td>
                </tr>
              ) : (
                data.attempts.map((att) => (
                  <tr key={att.id} className="hover:bg-white/[0.02]">
                    <td className="py-2 px-3 text-[#94A3B8] whitespace-nowrap">
                      {formatAlgiersDateTime(att.timestamp)}
                    </td>
                    <td className="py-2 px-3 text-[#CBD5E1] whitespace-nowrap">{att.ipMasked}</td>
                    <td className="py-2 px-3 text-[#94A3B8] whitespace-nowrap">
                      {att.email || att.userId || 'guest'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={
                          att.ok ? 'text-[#00FF87] font-semibold' : 'text-[#FF4757] font-semibold'
                        }
                      >
                        {att.ok ? 'ALLOW' : 'DENY'}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-[#94A3B8] whitespace-nowrap">{att.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
