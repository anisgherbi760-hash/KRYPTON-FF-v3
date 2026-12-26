import { CheckCircle2, Globe, Loader2, RefreshCw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';

interface AdminBioSourceItem {
  id: 'pal-stu' | 'freefirestylecode' | 'github-ffbio';
  name: string;
  url: string;
  primaryLang: 'ar' | 'en';
  description: { ar: string; en: string; fr: string };
  enabled: boolean;
  ok: boolean;
  count: number;
  latencyMs?: number;
  lastCheckedAt?: string;
  error?: string;
}

interface AdminStudioBiosResponse {
  sources?: AdminBioSourceItem[];
  fetchedAt?: string | null;
  cachedCount?: number;
  error?: string;
}

interface AdminStudioBiosPanelProps {
  authToken: string | null;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminStudioBiosPanel({
  authToken,
  onNotice,
  onError,
}: AdminStudioBiosPanelProps) {
  const [sources, setSources] = useState<AdminBioSourceItem[]>([]);
  const [cachedCount, setCachedCount] = useState(0);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadSources = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const qs = forceRefresh ? '?refresh=1' : '';
        const res = await fetch(apiUrl(`/api/admin/studio/bios${qs}`), {
          cache: 'no-store',
          credentials: 'include',
          headers: getAuthHeaders(authToken),
        });
        const parsed = await readJsonSafe<AdminStudioBiosResponse>(res);
        if (!parsed.ok || !Array.isArray(parsed.data?.sources)) {
          onError(parsed.error || 'تعذّر جلب حالة مصادر البايوهات.');
          return;
        }
        setSources(parsed.data.sources);
        setCachedCount(parsed.data.cachedCount ?? 0);
        setFetchedAt(parsed.data.fetchedAt ?? null);
        if (forceRefresh) {
          onNotice('تم تحديث مصادر البايوهات وفحص اتصالها بنجاح.');
        }
      } catch {
        onError('خطأ في الشبكة أثناء جلب مصادر البايوهات.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, onError, onNotice]
  );

  useEffect(() => {
    void loadSources(false);
  }, [loadSources]);

  const handleToggle = async (source: AdminBioSourceItem) => {
    setTogglingId(source.id);
    try {
      const res = await fetch(apiUrl(`/api/admin/studio/bios/${encodeURIComponent(source.id)}`), {
        method: 'PATCH',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ enabled: !source.enabled }),
      });
      const parsed = await readJsonSafe<AdminStudioBiosResponse>(res);
      if (!parsed.ok || !Array.isArray(parsed.data?.sources)) {
        onError(parsed.error || 'تعذّر تحديث حالة المصدر.');
        return;
      }
      setSources(parsed.data.sources);
      setCachedCount(parsed.data.cachedCount ?? 0);
      setFetchedAt(parsed.data.fetchedAt ?? null);
      onNotice(
        !source.enabled
          ? `تم تفعيل مصدر ${source.name}.`
          : `تم تعطيل مصدر ${source.name}.`
      );
    } catch {
      onError('خطأ في الشبكة أثناء تحديث حالة المصدر.');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
            <Globe className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-bold text-[#F8FAFC]">
              إدارة مصادر البايوهات والزخارف (KRYPTON STUDIO)
            </h3>
            <p className="text-[11px] text-[#94A3B8]">
              {cachedCount} عنصر في الذاكرة المؤقتة
              {fetchedAt
                ? ` · آخر تحديث: ${new Date(fetchedAt).toLocaleString('ar-EG', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading || refreshing}
          onClick={() => void loadSources(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'جاري الفحص...' : 'تحديث وفحص المصادر'}</span>
        </button>
      </div>

      {loading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-[#94A3B8]">
          <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
          <span>جاري تحميل حالة المصادر...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {sources.map((src) => {
            const busy = togglingId === src.id;
            return (
              <div
                key={src.id}
                className="rounded-xl border border-white/10 bg-[#080B16] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-[#F8FAFC] truncate">{src.name}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">
                        {src.description.ar}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tabular text-[10px] uppercase px-2 py-0.5 rounded-md border border-white/10 bg-white/5 text-[#CBD5E1]">
                      {src.primaryLang}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
                    {!src.enabled ? (
                      <span className="text-[#94A3B8]">معطّل</span>
                    ) : src.ok ? (
                      <span className="inline-flex items-center gap-1 text-[#00FF87]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>متصل · {src.count} بايو</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-300">
                        <XCircle className="h-3.5 w-3.5" />
                        <span>{src.error || 'لم يتم الفحص بعد'}</span>
                      </span>
                    )}
                    {src.enabled && typeof src.latencyMs === 'number' && (
                      <span className="text-[#94A3B8]">· {src.latencyMs}ms</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggle(src)}
                  className={`w-full min-h-[38px] rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    src.enabled
                      ? 'border-rose-500/40 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20'
                      : 'border-[#00FF87]/45 bg-[#00FF87]/12 text-[#00FF87] hover:bg-[#00FF87]/20'
                  }`}
                >
                  {busy
                    ? 'جاري الحفظ...'
                    : src.enabled
                    ? 'تعطيل المصدر'
                    : 'تفعيل المصدر'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
