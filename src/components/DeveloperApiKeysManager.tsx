import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  Clock,
  Copy,
  Eye,
  FlaskConical,
  Info,
  KeyRound,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { formatAlgiersDate, formatAlgiersDateTime } from '../lib/dateTime.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type { GatewayKeyRow, GatewayRateLimitWindow, GatewayScope } from '../types/krypton.ts';

export type ApiKeyStatusFilter = 'all' | 'active' | 'disabled' | 'expired' | 'revoked';

export interface CreateApiKeyPayload {
  name: string;
  description?: string;
  scopes: GatewayScope[];
  rateLimit: number;
  rateLimitWindow: GatewayRateLimitWindow;
  rateLimitPerMinute?: number;
  expiresAt: null;
}

export interface DeveloperApiKeysManagerProps {
  keys: GatewayKeyRow[];
  loading: boolean;
  lang: SupportedLanguage;
  maxRateLimit?: number;
  maxKeys?: number;
  variant?: 'admin' | 'hacker';
  onCreate: (payload: CreateApiKeyPayload) => Promise<{ plaintextKey?: string } | null>;
  onToggleEnabled: (key: GatewayKeyRow) => Promise<void>;
  onRevoke: (keyId: string) => Promise<void>;
  onDelete: (key: GatewayKeyRow) => Promise<void>;
  onRegenerate?: (key: GatewayKeyRow) => Promise<{ plaintextKey?: string } | null>;
  onUseInTester?: (plaintextKey: string) => void;
  externalRevealedKey?: string | null;
  onClearExternalRevealedKey?: () => void;
}

export const CANONICAL_SCOPES_CONFIG: Array<{
  id: GatewayScope;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    id: 'lookup',
    nameAr: 'فحص الحسابات (lookup)',
    nameEn: 'Account Lookup (lookup)',
    descAr: 'فحص معلومات وبيانات حسابات Free Fire بالكامل',
    descEn: 'Full Free Fire account profile and data lookup',
  },
  {
    id: 'stats',
    nameAr: 'إحصائيات النظام (stats)',
    nameEn: 'System Stats (stats)',
    descAr: 'فحص صحة البوابة ومؤشرات السيرفرات',
    descEn: 'Gateway health, latency, and status endpoints',
  },
  {
    id: 'like',
    nameAr: 'الإعجابات (like)',
    nameEn: 'Likes Service (like)',
    descAr: 'إرسال واستعلام إعجابات حسابات Free Fire',
    descEn: 'Submit and query Free Fire player likes orders',
  },
  {
    id: 'banner',
    nameAr: 'البانر والبطاقات (banner)',
    nameEn: 'Prime Banner (banner)',
    descAr: 'جلب بانرات Prime وبطاقات البروفايل الرسمية',
    descEn: 'Fetch Prime banners and official profile assets',
  },
  {
    id: 'pubg',
    nameAr: 'ببجي موبايل (pubg)',
    nameEn: 'PUBG Mobile (pubg)',
    descAr: 'فحص بيانات ورتب حسابات PUBG Mobile',
    descEn: 'PUBG Mobile account and rank verification',
  },
];

export function DeveloperApiKeysManager({
  keys,
  loading,
  lang,
  maxKeys,
  variant = 'hacker',
  onCreate,
  onToggleEnabled,
  onRevoke,
  onDelete,
  onRegenerate,
  onUseInTester,
  externalRevealedKey,
  onClearExternalRevealedKey,
}: DeveloperApiKeysManagerProps) {
  const isAr = lang === 'ar';
  const isHacker = variant === 'hacker';

  // Creation form state
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [rateLimit, setRateLimit] = useState<number>(0); // 0 = unlimited
  const [rateLimitWindow, setRateLimitWindow] = useState<GatewayRateLimitWindow>('minute');
  const [selectedScopes, setSelectedScopes] = useState<GatewayScope[]>([
    'lookup',
    'stats',
    'pubg',
  ]);

  // One-time reveal modal state
  const [revealedData, setRevealedData] = useState<{
    key: string;
    appName: string;
    scopes: GatewayScope[];
    rateLimit: number;
    rateLimitWindow: GatewayRateLimitWindow;
  } | null>(null);

  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedPrefixId, setCopiedPrefixId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);

  // Search & Filter
  const [keySearch, setKeySearch] = useState('');
  const [keyStatusFilter, setKeyStatusFilter] = useState<ApiKeyStatusFilter>('all');

  // Details Modal
  const [detailsKey, setDetailsKey] = useState<GatewayKeyRow | null>(null);

  const toggleScope = (sc: GatewayScope) => {
    setSelectedScopes((prev) =>
      prev.includes(sc) ? prev.filter((item) => item !== sc) : [...prev, sc]
    );
  };

  const filteredKeys = useMemo(() => {
    const q = keySearch.trim().toLowerCase();
    return keys.filter((k) => {
      if (keyStatusFilter !== 'all' && k.status !== keyStatusFilter) return false;
      if (!q) return true;
      return (
        k.name.toLowerCase().includes(q) ||
        (k.description || '').toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        k.id.toLowerCase().includes(q)
      );
    });
  }, [keySearch, keyStatusFilter, keys]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setLocalError(isAr ? 'يرجى إدخال اسم التطبيق أو المفتاح.' : 'Key or application name is required.');
      return;
    }
    if (selectedScopes.length === 0) {
      setLocalError(isAr ? 'يرجى تحديد صلاحية واحدة على الأقل.' : 'Select at least one scope.');
      return;
    }

    const numericLimit = Number(rateLimit);
    if (!Number.isFinite(numericLimit) || numericLimit < 0 || numericLimit > 100000) {
      setLocalError(
        isAr
          ? 'يجب أن يكون حد الطلبات عدداً بين 0 (غير محدود) و 100000.'
          : 'Rate limit must be a number between 0 (unlimited) and 100,000.'
      );
      return;
    }

    setCreating(true);
    setLocalError(null);
    onClearExternalRevealedKey?.();

    try {
      const parsedLimit = Math.floor(numericLimit);
      const result = await onCreate({
        name: cleanName,
        scopes: selectedScopes,
        rateLimit: parsedLimit,
        rateLimitWindow,
        rateLimitPerMinute: parsedLimit,
        expiresAt: null, // ZERO automatic expiration
      });

      if (result?.plaintextKey) {
        setRevealedData({
          key: result.plaintextKey,
          appName: cleanName,
          scopes: [...selectedScopes],
          rateLimit: parsedLimit,
          rateLimitWindow,
        });
        setCopiedKey(false);
        setName('');
        setRateLimit(0);
        setRateLimitWindow('minute');
        setSelectedScopes(['lookup', 'stats', 'pubg']);
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : isAr ? 'تعذر إنشاء المفتاح.' : 'Unable to create API key.');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyText = async (text: string, isPlaintext: boolean = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isPlaintext) {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      }
    } catch {
      // ignore
    }
  };

  const runRowAction = async (id: string, fn: () => Promise<void>) => {
    setBusyKeyId(id);
    setLocalError(null);
    try {
      await fn();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : isAr ? 'فشل تنفيذ الإجراء.' : 'Action failed.');
    } finally {
      setBusyKeyId(null);
    }
  };

  const limitReached = typeof maxKeys === 'number' && keys.length >= maxKeys;

  // Formatting helpers
  const formatLimitLabel = (limit?: number, windowUnit?: GatewayRateLimitWindow) => {
    const lim = typeof limit === 'number' ? limit : 0;
    if (lim === 0) {
      return isAr ? 'غير محدود (مفتوح)' : 'Unlimited (Open)';
    }
    const unitMapAr: Record<GatewayRateLimitWindow, string> = {
      minute: 'دقيقة',
      hour: 'ساعة',
      day: 'يوم',
    };
    const unitMapEn: Record<GatewayRateLimitWindow, string> = {
      minute: 'min',
      hour: 'hour',
      day: 'day',
    };
    const unitStr = isAr ? unitMapAr[windowUnit || 'minute'] : unitMapEn[windowUnit || 'minute'];
    return `${lim.toLocaleString()} / ${unitStr}`;
  };

  const formatWindowLabel = (w: GatewayRateLimitWindow) => {
    switch (w) {
      case 'minute':
        return isAr ? 'دقيقة (60 ثانية)' : 'Minute (60s)';
      case 'hour':
        return isAr ? 'ساعة واحدة (3600 ثانية)' : 'One Hour (3600s)';
      case 'day':
        return isAr ? 'يوم (24 ساعة)' : 'One Day (24h)';
    }
  };

  return (
    <div className="space-y-6">
      {/* SECTION 1: إنشاء مفتاح API جديد */}
      <section
        className={`rounded-xl border ${
          isHacker
            ? 'border-[#00FF87]/30 bg-[#050907]/95 shadow-[0_0_35px_rgba(0,255,135,0.05)]'
            : 'border-white/10 bg-[#0E1326]'
        } p-5 sm:p-6 space-y-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#FF8C33]" />
              <span>{isAr ? 'إنشاء مفتاح API جديد' : 'Create New API Key'}</span>
              {typeof maxKeys === 'number' && (
                <span className="font-mono text-xs text-[#94A3B8]">
                  ({keys.length}/{maxKeys})
                </span>
              )}
            </h2>
            <p className="mt-1 text-xs text-[#94A3B8]">
              {isAr
                ? 'أنشئ مفتاحاً مستقلاً لكل تطبيق أو بوت مع تحديد سقف طلبات خاص به (أو 0 لغير محدود).'
                : 'Create an independent API key for each application or bot with custom request limit (or 0 for unlimited).'}
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#00FF87] bg-[#00FF87]/10 px-2.5 py-1 rounded border border-[#00FF87]/30">
            HMAC-SHA256 • No Expiration
          </span>
        </div>

        {localError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{localError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            {/* Field 1: اسم المفتاح / التطبيق */}
            <div className="md:col-span-6 space-y-1.5">
              <label className="text-xs font-semibold text-[#CBD5E1] block">
                {isAr ? 'اسم المفتاح / التطبيق *' : 'Key / Application Name *'}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثال: My Discord Bot أو Telegram Checker' : 'e.g. Discord Bot or Web App'}
                maxLength={80}
                required
                className={`w-full min-h-[42px] rounded-lg border px-3 text-xs font-mono text-[#F8FAFC] focus:outline-none transition-colors ${
                  isHacker
                    ? 'border-[#00FF87]/30 bg-[#030604] placeholder:text-[#4D7561] focus:border-[#00FF87]'
                    : 'border-white/15 bg-[#080B16] focus:border-[#FF8C33]'
                }`}
              />
            </div>

            {/* Field 2: حد الطلبات (0 = مفتوح) */}
            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-[#CBD5E1] block">
                {isAr ? 'حد الطلبات (0 = مفتوح)' : 'Request Limit (0 = open)'}
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                value={rateLimit}
                onChange={(e) => setRateLimit(Math.max(0, parseInt(e.target.value, 10) || 0))}
                className={`w-full min-h-[42px] rounded-lg border px-3 text-xs font-mono text-[#F8FAFC] tabular-nums focus:outline-none transition-colors ${
                  isHacker
                    ? 'border-[#00FF87]/30 bg-[#030604] focus:border-[#00FF87]'
                    : 'border-white/15 bg-[#080B16] focus:border-[#FF8C33]'
                }`}
              />
              <span className="text-[10px] text-[#94A3B8] block">
                {rateLimit === 0
                  ? isAr
                    ? 'طلبات غير محدودة (Unlimited)'
                    : 'Unlimited requests'
                  : isAr
                  ? `${rateLimit} طلب في النافذة المحددة`
                  : `${rateLimit} requests per window`}
              </span>
            </div>

            {/* Field 3: نافذة الاحتساب */}
            <div className="md:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-[#CBD5E1] block">
                {isAr ? 'نافذة الاحتساب' : 'Rate-Limit Window'}
              </label>
              <select
                value={rateLimitWindow}
                onChange={(e) => setRateLimitWindow(e.target.value as GatewayRateLimitWindow)}
                className={`w-full min-h-[42px] rounded-lg border px-3 text-xs font-mono text-[#F8FAFC] focus:outline-none transition-colors ${
                  isHacker
                    ? 'border-[#00FF87]/30 bg-[#030604] focus:border-[#00FF87]'
                    : 'border-white/15 bg-[#080B16] focus:border-[#FF8C33]'
                }`}
              >
                <option value="minute" className="bg-[#050907] text-[#E6FFF2]">
                  {formatWindowLabel('minute')}
                </option>
                <option value="hour" className="bg-[#050907] text-[#E6FFF2]">
                  {formatWindowLabel('hour')}
                </option>
                <option value="day" className="bg-[#050907] text-[#E6FFF2]">
                  {formatWindowLabel('day')}
                </option>
              </select>
              <span className="text-[10px] text-[#94A3B8] block">
                {isAr ? 'فترة إعادة تعيين العداد' : 'Window counter reset period'}
              </span>
            </div>
          </div>

          {/* Field 4: صلاحيات المفتاح (Scopes) */}
          <div className="space-y-2 pt-1 border-t border-white/5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#CBD5E1]">
                {isAr ? 'صلاحيات المفتاح (Scopes) *' : 'Assigned Scopes *'}
              </label>
              <span className="text-[11px] font-mono text-[#00FF87]">
                {selectedScopes.length} / {CANONICAL_SCOPES_CONFIG.length} {isAr ? 'محددة' : 'selected'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {CANONICAL_SCOPES_CONFIG.map((sc) => {
                const active = selectedScopes.includes(sc.id);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => toggleScope(sc.id)}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border text-start cursor-pointer transition-all ${
                      active
                        ? 'border-[#00FF87]/60 bg-[#00FF87]/10 text-[#E6FFF2]'
                        : 'border-white/10 bg-[#030604]/60 text-[#94A3B8] hover:border-white/20'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        active
                          ? 'border-[#00FF87] bg-[#00FF87] text-[#030604]'
                          : 'border-white/30 bg-transparent'
                      }`}
                    >
                      {active && <Check className="h-3 w-3 stroke-[3]" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#F8FAFC]">
                        {isAr ? sc.nameAr : sc.nameEn}
                      </div>
                      <div className="text-[10px] text-[#94A3B8] truncate mt-0.5">
                        {isAr ? sc.descAr : sc.descEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-[11px] text-[#94A3B8] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#00FF87]" />
              <span>
                {isAr
                  ? 'المفاتيح دائمة الصلاحية ولا تنتهي تلقائياً حتى يقوم المشرف أو المطور بإلغائها.'
                  : 'API keys never expire automatically; they remain active until manually revoked.'}
              </span>
            </div>
            <button
              type="submit"
              disabled={creating || limitReached || !name.trim() || selectedScopes.length === 0}
              className="inline-flex items-center gap-2 rounded-lg bg-[#FF6B00] hover:bg-[#FF8C33] px-5 py-2.5 text-xs font-bold font-mono text-[#030604] disabled:opacity-50 cursor-pointer shadow-lg transition-colors ms-auto"
            >
              {creating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              <span>{isAr ? 'إنشاء مفتاح جديد' : 'Create New Key'}</span>
            </button>
          </div>
        </form>

        {/* ONE-TIME REVEAL MODAL / BANNER */}
        {revealedData && (
          <div className="rounded-xl border border-[#00FF87]/50 bg-[#00FF87]/15 p-4 sm:p-5 space-y-3 animate-in fade-in">
            <div className="flex items-center justify-between gap-2 border-b border-[#00FF87]/25 pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#00FF87]" />
                <span className="text-xs sm:text-sm font-bold text-[#00FF87]">
                  {isAr ? 'تم إصدار المفتاح بنجاح — انسخه الآن' : 'API Key Successfully Generated — Copy Now'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setRevealedData(null)}
                className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 cursor-pointer"
                title={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-xs text-[#E6FFF2] space-y-1">
              <div>
                <span className="text-[#94A3B8]">{isAr ? 'التطبيق:' : 'Application:'}</span>{' '}
                <strong className="text-[#F8FAFC]">{revealedData.appName}</strong>
              </div>
              <div>
                <span className="text-[#94A3B8]">{isAr ? 'سقف الطلبات:' : 'Request Limit:'}</span>{' '}
                <span className="font-mono text-[#00FF87]">
                  {formatLimitLabel(revealedData.rateLimit, revealedData.rateLimitWindow)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[#94A3B8]">{isAr ? 'الصلاحيات:' : 'Scopes:'}</span>
                {revealedData.scopes.map((s) => (
                  <span
                    key={s}
                    className="rounded bg-black/50 border border-[#00FF87]/30 px-1.5 py-0.5 text-[10px] font-mono text-[#00FF87]"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>

            {/* Plaintext Key Box */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <code
                dir="ltr"
                data-allow-copy="true"
                className="flex-1 min-w-[240px] truncate rounded-lg bg-black/80 border border-[#00FF87]/40 px-3 py-2 text-xs font-mono text-[#00FF87] select-all tracking-wider"
              >
                {revealedData.key}
              </code>
              <button
                type="button"
                data-copy-btn="true"
                onClick={() => void handleCopyText(revealedData.key, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87] hover:bg-[#33FFA3] px-4 py-2 text-xs font-mono font-bold text-[#030604] cursor-pointer shadow transition-colors"
              >
                {copiedKey ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copiedKey ? (isAr ? 'تم النسخ!' : 'Copied!') : isAr ? 'نسخ المفتاح' : 'Copy Key'}</span>
              </button>
              {onUseInTester && (
                <button
                  type="button"
                  onClick={() => onUseInTester(revealedData.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/15 px-3 py-2 text-xs font-mono text-[#00E5FF] hover:bg-[#00E5FF]/25 cursor-pointer"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>{isAr ? 'اختبر الآن' : 'Test Key'}</span>
                </button>
              )}
            </div>

            <div className="text-[11px] text-amber-300 flex items-center gap-1.5 pt-1">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {isAr
                  ? 'تنبيه أمني: يُعرض المفتاح الصريح لمرة واحدة فقط ولن يتم تخزينه أو إظهاره مجدداً.'
                  : 'Security Notice: This plaintext key is shown once only and will never be displayed again.'}
              </span>
            </div>
          </div>
        )}

        {/* External Revealed Key support */}
        {externalRevealedKey && !revealedData && (
          <div className="rounded-xl border border-[#00FF87]/40 bg-[#00FF87]/10 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-[#00FF87] font-bold">
              <span>{isAr ? 'مفتاح مسترجع / مجدد:' : 'Regenerated Key:'}</span>
              <button
                type="button"
                onClick={onClearExternalRevealedKey}
                className="text-[#94A3B8] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code
                dir="ltr"
                data-allow-copy="true"
                className="flex-1 min-w-[240px] truncate rounded bg-black/60 px-2 py-1 text-xs font-mono text-[#00FF87] select-all"
              >
                {externalRevealedKey}
              </code>
              <button
                type="button"
                data-copy-btn="true"
                onClick={() => void handleCopyText(externalRevealedKey, true)}
                className="rounded border border-white/20 bg-[#080B16] px-3 py-1 text-xs text-white"
              >
                {copiedKey ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* SECTION 2: قائمة المفاتيح وإدارتها */}
      <section
        className={`rounded-xl border ${
          isHacker ? 'border-[#00FF87]/25 bg-[#050907]/92' : 'border-white/10 bg-[#0E1326]'
        } p-5 sm:p-6 space-y-4`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[#F8FAFC] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#00FF87]" />
              <span>{isAr ? 'قائمة المفاتيح وإدارتها' : 'API Keys Management'}</span>
              <span className="font-mono text-xs text-[#94A3B8]">({keys.length})</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              {isAr
                ? 'استعراض جميع المفاتيح الصادرة، مراقبة الاستخدام، وتفعيل أو تعطيل أو إلغاء المفاتيح.'
                : 'Manage all issued API keys, monitor usage quotas, and toggle or revoke access.'}
            </p>
          </div>

          {/* Search & Status filter */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={keySearch}
              onChange={(e) => setKeySearch(e.target.value)}
              placeholder={isAr ? 'بحث بالاسم أو البادئة...' : 'Search by name or prefix...'}
              className="min-h-[34px] rounded-lg border border-white/15 bg-[#030604] px-3 text-xs font-mono text-[#F8FAFC] placeholder:text-[#4D7561] focus:border-[#00FF87] focus:outline-none"
            />
            <div className="flex items-center gap-1">
              {(['all', 'active', 'disabled', 'revoked'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setKeyStatusFilter(st)}
                  className={`rounded px-2.5 py-1 text-[11px] font-mono cursor-pointer transition-colors ${
                    keyStatusFilter === st
                      ? 'border border-[#FF6B00]/60 bg-[#FF6B00]/15 text-[#FF8C33]'
                      : 'border border-white/10 bg-[#030604] text-[#94A3B8]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table of Keys */}
        <div className="overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-start text-xs font-mono tabular-nums">
            <thead className="bg-[#07100B] text-[#6AA885] border-b border-white/10">
              <tr>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'اسم التطبيق' : 'Application Name'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'البادئة' : 'Key Prefix'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'الصلاحيات' : 'Assigned Scopes'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'سقف الطلبات' : 'Request Limit'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'الاستخدام' : 'Usage'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'التواريخ' : 'Timestamps'}</th>
                <th className="py-3 px-3 text-start font-bold">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3 px-3 text-end font-bold">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[#94A3B8] font-sans">
                    {loading
                      ? isAr
                        ? 'جاري تحميل المفاتيح...'
                        : 'Loading keys...'
                      : isAr
                      ? 'لا توجد مفاتيح مطابقة.'
                      : 'No API keys found.'}
                  </td>
                </tr>
              ) : (
                filteredKeys.map((k) => {
                  const isBusy = busyKeyId === k.id;
                  const limit = k.rateLimit !== undefined ? k.rateLimit : k.rateLimitPerMinute;
                  const windowUnit = k.rateLimitWindow || 'minute';

                  return (
                    <tr
                      key={k.id}
                      className="hover:bg-white/[0.02] transition-colors"
                    >
                      {/* 1. Application Name */}
                      <td className="py-3 px-3">
                        <div className="font-sans font-bold text-[#F8FAFC]">{k.name}</div>
                        {k.description && (
                          <div className="font-sans text-[11px] text-[#94A3B8] max-w-[200px] truncate">
                            {k.description}
                          </div>
                        )}
                      </td>

                      {/* 2. Masked Key Prefix */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[#00FF87] tracking-wider">{k.keyPrefix}•••</span>
                          <button
                            type="button"
                            onClick={() => {
                              void handleCopyText(k.keyPrefix);
                              setCopiedPrefixId(k.id);
                              setTimeout(() => setCopiedPrefixId(null), 1500);
                            }}
                            className="text-[#94A3B8] hover:text-[#00FF87] p-0.5"
                            title={isAr ? 'نسخ البادئة' : 'Copy prefix'}
                          >
                            {copiedPrefixId === k.id ? (
                              <Check className="h-3 w-3 text-[#00FF87]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                        <div className="text-[10px] text-[#64748B]">{k.id.slice(0, 8)}</div>
                      </td>

                      {/* 3. Assigned Scopes */}
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[180px]">
                          {k.scopes.map((s) => (
                            <span
                              key={s}
                              className="rounded bg-black/60 border border-white/10 px-1.5 py-0.5 text-[10px] font-mono text-[#CBD5E1]"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* 4. Request Limit & Rate-limit window */}
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#F8FAFC]">
                          {limit === 0 ? (
                            <span className="text-[#00FF87]">
                              {isAr ? 'مفتوح (غير محدود)' : 'Unlimited (Open)'}
                            </span>
                          ) : (
                            formatLimitLabel(limit, windowUnit)
                          )}
                        </div>
                        <div className="text-[10px] text-[#94A3B8]">
                          {formatWindowLabel(windowUnit)}
                        </div>
                      </td>

                      {/* 5. Usage */}
                      <td className="py-3 px-3">
                        <div>
                          <span className="text-[#F8FAFC]">{k.totalRequests.toLocaleString()}</span> req
                        </div>
                        <div className="text-[10px] text-[#94A3B8]">
                          <span className="text-[#00FF87]">{k.successCount} ok</span> •{' '}
                          <span className="text-red-400">{k.failureCount} err</span>
                        </div>
                      </td>

                      {/* 6. Creation date & Last used */}
                      <td className="py-3 px-3 text-[10px] text-[#94A3B8]">
                        <div>
                          {isAr ? 'أنشئ:' : 'Created:'} {formatAlgiersDate(k.createdAt)}
                        </div>
                        <div>
                          {isAr ? 'استخدم:' : 'Used:'}{' '}
                          {k.lastUsedAt
                            ? formatAlgiersDateTime(k.lastUsedAt, {
                                includeSeconds: false,
                                includeTz: true,
                              })
                            : '—'}
                        </div>
                      </td>

                      {/* 7. Current Status */}
                      <td className="py-3 px-3">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            k.status === 'active'
                              ? 'bg-[#00FF87]/15 text-[#00FF87] border border-[#00FF87]/30'
                              : k.status === 'revoked'
                              ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                              : 'bg-amber-400/15 text-amber-300 border border-amber-400/30'
                          }`}
                        >
                          {k.status}
                        </span>
                      </td>

                      {/* 8. Actions */}
                      <td className="py-3 px-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {/* View Details */}
                          <button
                            type="button"
                            onClick={() => setDetailsKey(k)}
                            title={isAr ? 'عرض التفاصيل' : 'View Details'}
                            className="rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:border-[#00FF87]/50 hover:text-[#00FF87] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {/* Toggle Enabled / Disabled */}
                          {k.status !== 'revoked' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runRowAction(k.id, () => onToggleEnabled(k))}
                              title={k.enabled ? (isAr ? 'تعطيل' : 'Disable') : isAr ? 'تفعيل' : 'Enable'}
                              className={`rounded-lg border p-1.5 cursor-pointer disabled:opacity-40 transition-colors ${
                                k.enabled
                                  ? 'border-white/10 text-[#CBD5E1] hover:border-amber-400/50 hover:text-amber-300'
                                  : 'border-[#00FF87]/40 text-[#00FF87] bg-[#00FF87]/10'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Regenerate Key */}
                          {onRegenerate && k.status !== 'revoked' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void runRowAction(k.id, async () => {
                                  const res = await onRegenerate(k);
                                  if (res?.plaintextKey) {
                                    setRevealedData({
                                      key: res.plaintextKey,
                                      appName: k.name,
                                      scopes: [...k.scopes],
                                      rateLimit: limit,
                                      rateLimitWindow: windowUnit,
                                    });
                                  }
                                })
                              }
                              title={isAr ? 'تجديد المفتاح' : 'Regenerate'}
                              className="rounded-lg border border-[#00FF87]/25 p-1.5 text-[#00FF87] hover:bg-[#00FF87]/10 disabled:opacity-40 cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Revoke */}
                          {k.status !== 'revoked' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runRowAction(k.id, () => onRevoke(k.id))}
                              title={isAr ? 'إلغاء نهائي' : 'Revoke'}
                              className="rounded-lg border border-amber-400/25 p-1.5 text-amber-300 hover:bg-amber-400/10 disabled:opacity-40 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Delete */}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void runRowAction(k.id, () => onDelete(k))}
                            title={isAr ? 'حذف' : 'Delete'}
                            className="rounded-lg border border-red-500/25 p-1.5 text-red-300 hover:bg-red-500/10 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* DETAILS MODAL */}
      {detailsKey && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-xl border border-[#00FF87]/30 bg-[#050907] p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-[#00FF87]" />
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  {isAr ? 'تفاصيل مفتاح API' : 'API Key Details'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailsKey(null)}
                className="text-[#94A3B8] hover:text-white p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs font-mono">
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'اسم التطبيق:' : 'Application:'}</span>
                <span className="text-[#F8FAFC] font-bold">{detailsKey.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'المعرف الفريد (ID):' : 'Key ID:'}</span>
                <span className="text-[#64748B]">{detailsKey.id}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'بادئة المفتاح:' : 'Key Prefix:'}</span>
                <span className="text-[#00FF87]">{detailsKey.keyPrefix}•••</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'سقف الطلبات:' : 'Request Limit:'}</span>
                <span className="text-[#F8FAFC]">
                  {formatLimitLabel(
                    detailsKey.rateLimit !== undefined ? detailsKey.rateLimit : detailsKey.rateLimitPerMinute,
                    detailsKey.rateLimitWindow
                  )}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'نافذة الاحتساب:' : 'Window:'}</span>
                <span className="text-[#F8FAFC]">{formatWindowLabel(detailsKey.rateLimitWindow || 'minute')}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'إجمالي الطلبات:' : 'Total Requests:'}</span>
                <span className="text-[#F8FAFC]">{detailsKey.totalRequests}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'الطلبات الناجحة:' : 'Success Requests:'}</span>
                <span className="text-[#00FF87]">{detailsKey.successCount}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'الطلبات الفاشلة:' : 'Failed Requests:'}</span>
                <span className="text-red-400">{detailsKey.failureCount}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'تاريخ الإنشاء:' : 'Created At:'}</span>
                <span className="text-[#CBD5E1]">{detailsKey.createdAt}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'آخر استخدام:' : 'Last Used:'}</span>
                <span className="text-[#CBD5E1]">{detailsKey.lastUsedAt || '—'}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-white/5">
                <span className="text-[#94A3B8]">{isAr ? 'الصلاحيات:' : 'Scopes:'}</span>
                <span className="text-[#00FF87]">{detailsKey.scopes.join(', ')}</span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailsKey(null)}
                className="rounded-lg bg-white/10 hover:bg-white/20 px-4 py-1.5 text-xs font-mono text-white cursor-pointer"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
