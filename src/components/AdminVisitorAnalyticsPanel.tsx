import { BarChart3, RefreshCw, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';

interface VisitorAnalyticsData {
  summary: {
    uniqueVisitors30d: number;
    dailyVisitors: number;
    weeklyVisitors: number;
    monthlyVisitors: number;
    newVisitors30d: number;
    returningVisitors30d: number;
    totalPageViews: number;
    totalTrackedUniqueEver: number;
  };
  chart: Array<{ date: string; unique: number; pageViews: number }>;
  privacyNotice: { ar: string; en: string; fr: string };
  generatedAt: string;
}

interface AdminVisitorAnalyticsPanelProps {
  authToken?: string | null;
  lang: 'ar' | 'en' | 'fr';
}

export function AdminVisitorAnalyticsPanel({
  authToken,
  lang,
}: AdminVisitorAnalyticsPanelProps) {
  const isAr = lang === 'ar';
  const [data, setData] = useState<VisitorAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/visitors/analytics'), {
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        cache: 'no-store',
      });
      const parsed = await readJsonSafe<VisitorAnalyticsData>(res);
      if (res.ok && parsed.data?.summary) {
        setData(parsed.data);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxBar = Math.max(1, ...(data?.chart.map((d) => d.pageViews) || [1]));

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BarChart3 className="h-5 w-5 text-[#00E5FF]" />
          <div>
            <h3 className="font-display text-base font-bold text-[#F8FAFC]">
              {isAr ? 'إحصائيات الزوار (مشفّرة بالخصوصية)' : 'Visitor Analytics (Privacy-Safe)'}
            </h3>
            <p className="text-xs text-[#94A3B8]">
              {isAr
                ? 'احتساب فريد لمدة 30 يوماً باستخدام HMAC-SHA256 دون حفظ أي IP خام.'
                : '30-day deduplicated counts using HMAC-SHA256 salted hashes — zero raw IPs stored.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{isAr ? 'تحديث' : 'Refresh'}</span>
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {[
              { label: isAr ? 'فريدون (30 يوم)' : 'Unique (30d)', value: data.summary.uniqueVisitors30d, color: 'text-[#00E5FF]' },
              { label: isAr ? 'اليوم' : 'Daily', value: data.summary.dailyVisitors, color: 'text-[#00FF87]' },
              { label: isAr ? 'الأسبوع' : 'Weekly', value: data.summary.weeklyVisitors, color: 'text-[#F8FAFC]' },
              { label: isAr ? 'الشهر' : 'Monthly', value: data.summary.monthlyVisitors, color: 'text-[#F8FAFC]' },
              { label: isAr ? 'زوار جدد' : 'New', value: data.summary.newVisitors30d, color: 'text-purple-300' },
              { label: isAr ? 'عائدون' : 'Returning', value: data.summary.returningVisitors30d, color: 'text-[#FF8C33]' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-white/10 bg-[#080B16] p-3">
                <div className="text-[11px] text-[#94A3B8] truncate">{stat.label}</div>
                <div className={`mt-1 font-mono-tabular text-lg font-bold ${stat.color}`}>
                  {stat.value.toLocaleString()}
                </div>
              </div>
            ))}
          </div>

          {/* 14-day responsive chart */}
          <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>{isAr ? 'حركة الزيارات (آخر 14 يوماً)' : 'Visits Trend (Last 14 Days)'}</span>
              <span className="font-mono-tabular">
                {isAr ? 'إجمالي الزيارات:' : 'Total Views:'} {data.summary.totalPageViews.toLocaleString()}
              </span>
            </div>
            <div className="flex items-end gap-1.5 h-28 pt-2">
              {data.chart.map((pt) => {
                const heightPct = Math.max(4, Math.round((pt.pageViews / maxBar) * 100));
                return (
                  <div
                    key={pt.date}
                    className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                    title={`${pt.date}: ${pt.unique} unique / ${pt.pageViews} views`}
                  >
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-[#FF6B00] to-[#00E5FF] transition-all"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[9px] font-mono-tabular text-[#94A3B8] hidden sm:inline">
                      {pt.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-[11px] text-amber-200 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{data.privacyNotice[lang] || data.privacyNotice.en}</span>
          </div>
        </>
      )}
    </div>
  );
}
