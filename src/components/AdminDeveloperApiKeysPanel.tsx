import {
  AlertTriangle,
  FlaskConical,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';
import type { GatewayAnalyticsPayload, GatewayKeyRow } from '../types/krypton.ts';
import {
  DeveloperApiKeysManager,
  type CreateApiKeyPayload,
} from './DeveloperApiKeysManager.tsx';

interface AdminDeveloperApiKeysPanelProps {
  authToken?: string | null;
  lang: SupportedLanguage;
  isSuperAdmin?: boolean;
  onOpenLab?: (plainKey?: string) => void;
  onOpenPortalSecurity?: () => void;
}

export function AdminDeveloperApiKeysPanel({
  authToken,
  lang,
  isSuperAdmin = false,
  onOpenLab,
  onOpenPortalSecurity,
}: AdminDeveloperApiKeysPanelProps) {
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const [data, setData] = useState<GatewayAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadKeysData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/gateway'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        cache: 'no-store',
      });
      const parsed = await readJsonSafe<GatewayAnalyticsPayload & { error?: string }>(res);
      if (!res.ok || !parsed.data?.summary) {
        setError(
          parsed.data?.error ||
            (isAr
              ? 'تعذر تحميل بيانات مفاتيح API للمطورين.'
              : isFr
              ? 'Impossible de charger les clés API développeur.'
              : 'Failed to load Developer API Keys.')
        );
        return;
      }
      setData(parsed.data);
    } catch {
      setError(
        isAr
          ? 'خطأ في الشبكة أثناء تحميل مفاتيح API.'
          : isFr
          ? 'Erreur réseau lors du chargement des clés API.'
          : 'Network error loading Developer API Keys.'
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, isAr, isFr]);

  useEffect(() => {
    void loadKeysData();
  }, [loadKeysData]);

  const handleCreate = async (
    payload: CreateApiKeyPayload
  ): Promise<{ plaintextKey?: string } | null> => {
    setError(null);
    const res = await fetch(apiUrl('/api/admin/gateway/keys'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(authToken),
      },
      body: JSON.stringify(payload),
    });
    const parsed = await readJsonSafe<{
      plaintextKey?: string;
      error?: string;
      issues?: Array<{ path?: string; message?: string }>;
    }>(res);
    if (!res.ok || !parsed.data?.plaintextKey) {
      const issueDetail =
        Array.isArray(parsed.data?.issues) && parsed.data.issues.length > 0
          ? parsed.data.issues
              .map((i) => (i.path ? `${i.path}: ${i.message || 'invalid'}` : i.message || ''))
              .filter(Boolean)
              .join(' | ')
          : '';
      const baseError = parsed.data?.error || 'Could not create API key.';
      throw new Error(
        issueDetail && !baseError.includes(issueDetail)
          ? `${baseError} (${issueDetail})`
          : baseError
      );
    }
    await loadKeysData();
    return { plaintextKey: parsed.data.plaintextKey };
  };

  const handleToggleEnabled = async (key: GatewayKeyRow) => {
    setError(null);
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(authToken),
      },
      body: JSON.stringify({ enabled: !key.enabled }),
    });
    if (!res.ok) {
      const parsed = await readJsonSafe<{ error?: string }>(res);
      setError(parsed.data?.error || 'Could not update API key.');
      return;
    }
    await loadKeysData();
  };

  const handleRevoke = async (keyId: string) => {
    setError(null);
    const res = await fetch(
      apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(keyId)}/revoke`),
      {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      }
    );
    if (!res.ok) {
      const parsed = await readJsonSafe<{ error?: string }>(res);
      setError(parsed.data?.error || 'Could not revoke API key.');
      return;
    }
    await loadKeysData();
  };

  const handleDelete = async (key: GatewayKeyRow) => {
    setError(null);
    const res = await fetch(apiUrl(`/api/admin/gateway/keys/${encodeURIComponent(key.id)}`), {
      method: 'DELETE',
      credentials: 'include',
      headers: getAuthHeaders(authToken),
    });
    if (!res.ok) {
      const parsed = await readJsonSafe<{ error?: string }>(res);
      setError(parsed.data?.error || 'Could not delete API key.');
      return;
    }
    await loadKeysData();
  };

  const stats = useMemo(() => {
    const keys = data?.keys || [];
    const totalKeys = data?.summary.totalKeys ?? keys.length;
    const activeKeys =
      data?.summary.activeKeys ?? keys.filter((k) => k.status === 'active').length;
    const inactiveOrRevoked = Math.max(0, totalKeys - activeKeys);
    return {
      totalKeys,
      activeKeys,
      inactiveOrRevoked,
      totalRequests: data?.summary.totalRequests ?? 0,
      successRate: data?.summary.successRate ?? 100,
      avgLatencyMs: data?.summary.avgLatencyMs ?? 0,
    };
  }, [data]);

  return (
    <div className="space-y-5">
      {/* Dedicated Header & Summary */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF] shrink-0">
              <KeyRound className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-bold text-[#F8FAFC]">
                  {isAr
                    ? 'إدارة مفاتيح API للمطورين'
                    : isFr
                    ? 'Gestion des clés API développeur'
                    : 'Developer API Keys Management'}
                </h2>
                <span className="text-[11px] font-mono-tabular text-[#00FF87]">
                  · SHA-256 Vault
                </span>
              </div>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'إصدار مفاتيح بوابة KRYPTON v1، ضبط الصلاحيات (Scopes) وسقف الطلبات (أو غير محدود)، وتعطيل أو إلغاء أي مفتاح فوراً.'
                  : isFr
                  ? 'Émettez des clés KRYPTON v1, définissez les portées et limites de débit, ou révoquez toute clé instantanément.'
                  : 'Issue KRYPTON v1 gateway keys, configure scopes and rate limits (or unlimited), and disable or revoke keys instantly.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadKeysData()}
              disabled={loading}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : isFr ? 'Actualiser' : 'Refresh'}</span>
            </button>

            {onOpenLab && (
              <button
                type="button"
                onClick={() => onOpenLab()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#FF8C33]/45 bg-[#FF8C33]/12 px-3.5 py-1.5 text-xs font-bold text-[#FF8C33] hover:bg-[#FF8C33]/20 cursor-pointer whitespace-nowrap"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                <span>
                  {isAr
                    ? 'فتح مختبر API'
                    : isFr
                    ? 'Ouvrir Labo API'
                    : 'Open Developer API Lab'}
                </span>
              </button>
            )}

            {isSuperAdmin && onOpenPortalSecurity && (
              <button
                type="button"
                onClick={onOpenPortalSecurity}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#00E5FF]/50 hover:text-[#F8FAFC] cursor-pointer whitespace-nowrap"
              >
                <Lock className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>
                  {isAr
                    ? 'كود بوابة المطورين'
                    : isFr
                    ? 'Code Portail Dev'
                    : 'Portal Access Code'}
                </span>
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">{isAr ? 'إجمالي المفاتيح' : 'Total Keys'}</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {stats.totalKeys}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">{isAr ? 'المفاتيح النشطة' : 'Active Keys'}</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00FF87]">
              {stats.activeKeys}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">
              {isAr ? 'معطّلة / ملغاة' : 'Disabled / Revoked'}
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-amber-300">
              {stats.inactiveOrRevoked}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">
              {isAr ? 'طلبات البوابة' : 'Gateway Requests'}
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#00E5FF]">
              {stats.totalRequests.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">{isAr ? 'نسبة النجاح' : 'Success Rate'}</div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {stats.successRate}%
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-3">
            <div className="text-[#94A3B8]">
              {isAr ? 'متوسط الاستجابة' : 'Avg Latency'}
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#FF8C33]">
              {stats.avgLatencyMs} ms
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8] border-t border-white/10 pt-3">
          <ShieldCheck className="h-3.5 w-3.5 text-[#00FF87] shrink-0" />
          <span>
            {isAr
              ? 'يُعرض المفتاح الكامل مرة واحدة فقط عند الإنشاء وتُحفظ بصمة SHA-256 في قاعدة بيانات Supabase.'
              : 'Plaintext keys are revealed once at creation; only SHA-256 hashes are persisted in Supabase.'}
          </span>
        </div>
      </div>

      {/* Unified Keys Lifecycle Manager */}
      <DeveloperApiKeysManager
        keys={data?.keys || []}
        loading={loading}
        lang={lang}
        maxRateLimit={600}
        variant="admin"
        onCreate={handleCreate}
        onToggleEnabled={handleToggleEnabled}
        onRevoke={handleRevoke}
        onDelete={handleDelete}
        onUseInTester={onOpenLab ? (plainKey) => onOpenLab(plainKey) : undefined}
      />
    </div>
  );
}
