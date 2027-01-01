import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type { AccountVpnSecurityRecord } from '../types/krypton.ts';

interface AdminVpnBansSectionProps {
  authToken: string | null;
  maxVpnStrikes: number;
  onChanged?: () => void;
}

export function AdminVpnBansSection({
  authToken,
  maxVpnStrikes,
  onChanged,
}: AdminVpnBansSectionProps) {
  const [records, setRecords] = useState<AccountVpnSecurityRecord[]>([]);
  const [bannedCount, setBannedCount] = useState(0);
  const [flaggedCount, setFlaggedCount] = useState(0);
  const [filter, setFilter] = useState<'all' | 'banned' | 'flagged'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionUserId, setActionUserId] = useState<string | null>(null);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ filter });
      if (search.trim()) qs.set('search', search.trim());
      const res = await fetch(apiUrl(`/api/admin/vpn-protection/accounts?${qs.toString()}`), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const json = await readJsonSafe<{
        records?: AccountVpnSecurityRecord[];
        bannedUsersCount?: number;
        flaggedUsersCount?: number;
        error?: string;
      }>(res);
      if (!res.ok || !json.data) {
        setError(json.data?.error || json.error || 'تعذّر جلب قائمة الحسابات المحظورة.');
        return;
      }
      setRecords(Array.isArray(json.data.records) ? json.data.records : []);
      setBannedCount(json.data.bannedUsersCount ?? 0);
      setFlaggedCount(json.data.flaggedUsersCount ?? 0);
    } catch {
      setError('خطأ في الاتصال أثناء جلب سجل الحظر الأمني.');
    } finally {
      setLoading(false);
    }
  }, [authToken, filter, search]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const handleUnban = async (rec: AccountVpnSecurityRecord) => {
    setActionUserId(rec.userId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/vpn-protection/accounts/${encodeURIComponent(rec.userId)}/unban`),
        {
          method: 'POST',
          cache: 'no-store',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(authToken),
          },
          body: JSON.stringify({ resetStrikes: true }),
        }
      );
      const json = await readJsonSafe<{ ok?: boolean; error?: string }>(res);
      if (!res.ok || !json.data?.ok) {
        setError(json.data?.error || json.error || 'تعذّر رفع الحظر عن الحساب.');
        return;
      }
      setNotice(`تم رفع الحظر وتصفير محاولات VPN للحساب: ${rec.email || rec.username}`);
      await loadAccounts();
      onChanged?.();
    } catch {
      setError('تعذّر الاتصال بالخادم لرفع الحظر.');
    } finally {
      setActionUserId(null);
    }
  };

  return (
    <div
      dir="rtl"
      className="rounded-xl border border-red-500/30 bg-[#080B16]/80 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-display text-sm font-bold text-[#F8FAFC]">
            <Ban className="h-4 w-4 text-red-400 shrink-0" />
            <span>إدارة الحظر التلقائي ومحاولات VPN</span>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            حسابات الإدارة (Admin) مستثناة تلقائياً عبر التحقق من صلاحيات RBAC في الخادم مهما بلغ عدد المحاولات.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-lg border border-red-500/35 bg-red-500/12 px-2.5 py-1 font-mono-tabular font-bold text-red-300">
            محظورون: {bannedCount}
          </span>
          <span className="rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1 font-mono-tabular font-bold text-amber-200">
            محاولات مسجلة: {flaggedCount}
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAccounts()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#F8FAFC] hover:border-[#00E5FF] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-[#00FF87]/40 bg-[#00FF87]/10 px-3 py-2 text-xs font-semibold text-[#00FF87] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-300">
          {error}
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all' as const, label: 'الكل' },
            { id: 'banned' as const, label: 'المحظورون' },
            { id: 'flagged' as const, label: 'لديهم محاولات' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                filter === tab.id
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-white/10 bg-[#0E1326] text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-3 h-3.5 w-3.5 text-[#94A3B8]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث بالبريد الإلكتروني أو اسم المستخدم أو السبب..."
            className="w-full rounded-lg border border-white/10 bg-[#0E1326] py-1.5 ps-8 pe-3 text-xs text-[#F8FAFC] placeholder-[#64748B] focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-white/10">
        <table className="w-full text-start text-xs">
          <thead className="bg-[#0E1326] text-[#94A3B8] border-b border-white/10">
            <tr>
              <th className="px-3 py-2.5 text-start">المستخدم</th>
              <th className="px-3 py-2.5 text-start">الحالة</th>
              <th className="px-3 py-2.5 text-start">محاولات VPN</th>
              <th className="px-3 py-2.5 text-start">سبب الحظر / آخر رصد</th>
              <th className="px-3 py-2.5 text-start">تاريخ الحظر</th>
              <th className="px-3 py-2.5 text-start">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {loading && records.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#94A3B8]">
                  <Loader2 className="inline h-4 w-4 animate-spin me-2 text-[#00E5FF]" />
                  جاري تحميل السجل الأمني...
                </td>
              </tr>
            ) : records.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#94A3B8]">
                  لا توجد حسابات محظورة أو مخالفات VPN مسجلة حالياً.
                </td>
              </tr>
            ) : (
              records.map((rec) => {
                const isExpanded = expandedUserId === rec.userId;
                return (
                  <tr key={rec.userId} className="align-top hover:bg-white/[0.02]">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="font-bold text-[#F8FAFC]">{rec.username || 'لاعب'}</div>
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8]" dir="ltr">
                        {rec.email}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {rec.banned ? (
                        <span className="inline-flex items-center gap-1 rounded border border-red-500/45 bg-red-500/15 px-2 py-0.5 text-[11px] font-bold text-red-300">
                          <Ban className="h-3 w-3" />
                          محظور
                        </span>
                      ) : rec.strikes > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                          تحذير
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-[#00FF87]/40 bg-[#00FF87]/10 px-2 py-0.5 text-[11px] font-bold text-[#00FF87]">
                          <ShieldCheck className="h-3 w-3" />
                          سليم
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono-tabular whitespace-nowrap">
                      <span className={rec.banned ? 'text-red-300 font-bold' : 'text-[#00E5FF] font-bold'}>
                        {rec.strikes} / {maxVpnStrikes}
                      </span>
                    </td>
                    <td className="px-3 py-3 max-w-[260px]">
                      <div className="text-[#E2E8F0] break-words">
                        {rec.banReason ||
                          (rec.lastStrikeReason
                            ? `آخر رصد: ${rec.lastStrikeReason} (${rec.lastStrikeIpMasked || 'hidden'})`
                            : '—')}
                      </div>
                      {isExpanded && rec.strikeHistory.length > 0 && (
                        <div className="mt-2.5 space-y-1.5 rounded-lg border border-white/10 bg-[#0E1326] p-2.5">
                          <div className="text-[10px] font-bold text-[#00E5FF]">
                            سجل المحاولات الأمنية ({rec.strikeHistory.length})
                          </div>
                          {rec.strikeHistory.map((h) => (
                            <div
                              key={h.id}
                              className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-1.5 text-[10px]"
                            >
                              <span className="font-mono-tabular text-amber-200 font-bold">
                                #{h.strikeNumber} · {h.reason}{' '}
                                <span className="text-[9px] font-semibold text-[#00E5FF]">
                                  ({h.eventSource === 'login' ? 'دخول' : 'طلب'})
                                </span>
                              </span>
                              <span className="font-mono-tabular text-[#94A3B8]" dir="ltr">
                                {h.ipMasked} · {h.provider}
                              </span>
                              <span className="font-mono-tabular text-[#64748B]" dir="ltr">
                                {formatAlgiersDateTime(h.createdAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 font-mono-tabular text-[11px] text-[#94A3B8] whitespace-nowrap" dir="ltr">
                      {rec.bannedAt
                        ? formatAlgiersDateTime(rec.bannedAt)
                        : rec.lastStrikeAt
                        ? formatAlgiersDateTime(rec.lastStrikeAt)
                        : '—'}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rec.strikeHistory.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedUserId((prev) =>
                                prev === rec.userId ? null : rec.userId
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-[11px] font-semibold text-[#CBD5E1] hover:border-[#00E5FF] cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            <span>السجل</span>
                          </button>
                        )}
                        {(rec.banned || rec.strikes > 0) && (
                          <button
                            type="button"
                            disabled={actionUserId === rec.userId}
                            onClick={() => void handleUnban(rec)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#00FF87]/45 bg-[#00FF87]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#00FF87] hover:bg-[#00FF87]/25 cursor-pointer disabled:opacity-50"
                          >
                            {actionUserId === rec.userId ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                            <span>{rec.banned ? 'رفع الحظر' : 'تصفير'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
