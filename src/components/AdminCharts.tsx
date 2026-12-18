import { useState } from 'react';
import type {
  AnalyticsSeriesPoint,
  AnalyticsTimeframe,
} from '../types/krypton.ts';

interface AdminChartsProps {
  charts: Record<AnalyticsTimeframe, AnalyticsSeriesPoint[]>;
  lang?: 'ar' | 'en' | 'fr';
}

const TIMEFRAME_LABELS: Record<
  AnalyticsTimeframe,
  { ar: string; en: string; fr: string }
> = {
  daily: { ar: 'يومي', en: 'Daily', fr: 'Jour' },
  weekly: { ar: 'أسبوعي', en: 'Weekly', fr: 'Semaine' },
  monthly: { ar: 'شهري', en: 'Monthly', fr: 'Mois' },
  yearly: { ar: 'سنوي', en: 'Yearly', fr: 'Année' },
};

const METRIC_LABELS = {
  dnaReferrals: {
    ar: 'بطاقات DNA والإحالات',
    en: 'DNA Cards & Referrals',
    fr: 'Cartes DNA & Parrainages',
  },
  users: {
    ar: 'نمو المستخدمين الجدد',
    en: 'New User Registrations',
    fr: 'Nouvelles Inscriptions',
  },
  checks: {
    ar: 'فحص حسابات FF وPUBG (نجاح/فشل)',
    en: 'FF & PUBG Checks (OK vs Failed)',
    fr: 'Vérifications FF & PUBG',
  },
};

export function AdminCharts({ charts, lang = 'en' }: AdminChartsProps) {
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('daily');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = charts[timeframe] || [];
  const maxDnaRef = Math.max(
    1,
    ...series.map((p) => (p.dnaCards || 0) + (p.referrals || 0))
  );
  const maxUsers = Math.max(1, ...series.map((p) => p.users));
  const maxChecks = Math.max(
    1,
    ...series.map((p) => p.uidChecks || (p.ffChecks || 0) + (p.pubgChecks || 0))
  );

  const chartWidth = 560;
  const chartHeight = 176;
  const padX = 34;
  const padY = 18;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padY * 2;

  const buildPolyline = (values: number[], maxVal: number) => {
    if (values.length === 0) return '';
    return values
      .map((val, idx) => {
        const x =
          values.length === 1
            ? padX + plotW / 2
            : padX + (idx / (values.length - 1)) * plotW;
        const y = padY + plotH - (val / maxVal) * plotH;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const buildAreaPath = (values: number[], maxVal: number) => {
    if (values.length === 0) return '';
    const pts = values.map((val, idx) => {
      const x =
        values.length === 1
          ? padX + plotW / 2
          : padX + (idx / (values.length - 1)) * plotW;
      const y = padY + plotH - (val / maxVal) * plotH;
      return { x, y };
    });
    const linePart = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const last = pts[pts.length - 1];
    const first = pts[0];
    return `${linePart} L ${last.x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${first.x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`;
  };

  const hoveredPoint =
    hoveredIdx !== null && series[hoveredIdx] ? series[hoveredIdx] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-[#F8FAFC]">
            {lang === 'ar'
              ? 'الرسوم البيانية التفاعلية'
              : lang === 'fr'
              ? 'Analytiques Interactives'
              : 'Interactive Growth & Activity Charts'}
          </h3>
          {hoveredPoint ? (
            <p className="text-xs text-[#00E5FF] font-mono-tabular mt-0.5">
              {hoveredPoint.label} · FF {hoveredPoint.ffChecks} · PUBG{' '}
              {hoveredPoint.pubgChecks} · DNA {hoveredPoint.dnaCards} · Ref{' '}
              {hoveredPoint.referrals} · Users {hoveredPoint.users}
            </p>
          ) : (
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {lang === 'ar'
                ? 'مرّر فوق أي نقطة لعرض الأرقام التفصيلية'
                : lang === 'fr'
                ? 'Survolez un point pour inspecter les métriques'
                : 'Hover any data point to inspect detailed period metrics'}
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="Chart timeframe"
          className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-lg border border-[#9333EA]/25 bg-[#080B16] p-1 w-full sm:w-auto"
        >
          {(['daily', 'weekly', 'monthly', 'yearly'] as AnalyticsTimeframe[]).map(
            (tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  setTimeframe(tf);
                  setHoveredIdx(null);
                }}
                className={`flex-1 sm:flex-none min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  timeframe === tf
                    ? 'bg-gradient-to-r from-[#9333EA] to-[#2563EB] text-[#F8FAFC] shadow-[0_4px_14px_-4px_rgba(147,51,234,0.65)]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {TIMEFRAME_LABELS[tf][lang]}
              </button>
            )
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* DNA Cards & Referrals Area Chart (Neon Cyan -> Electric Purple) */}
        <div className="rounded-xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-3 shadow-[0_10px_28px_-16px_rgba(0,229,255,0.28)]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">
              {METRIC_LABELS.dnaReferrals[lang]}
            </span>
            <span className="font-mono-tabular text-[#00E5FF] font-bold">
              {series.reduce((acc, item) => acc + (item.dnaCards || 0), 0)} DNA ·{' '}
              {series.reduce((acc, item) => acc + (item.referrals || 0), 0)} Ref
            </span>
          </div>
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-44 overflow-hidden"
            role="img"
            aria-label={METRIC_LABELS.dnaReferrals[lang]}
          >
            <defs>
              <linearGradient id="dnaRefGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.38" />
                <stop offset="65%" stopColor="#9333EA" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#080B16" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="dnaRefStroke" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#00E5FF" />
                <stop offset="100%" stopColor="#9333EA" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const y = padY + plotH - t * plotH;
              return (
                <line
                  key={t}
                  x1={padX}
                  x2={padX + plotW}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 3"
                />
              );
            })}
            <path
              d={buildAreaPath(
                series.map((s) => (s.dnaCards || 0) + (s.referrals || 0)),
                maxDnaRef
              )}
              fill="url(#dnaRefGrad)"
            />
            <polyline
              fill="none"
              stroke="url(#dnaRefStroke)"
              strokeWidth="2.75"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={buildPolyline(
                series.map((s) => (s.dnaCards || 0) + (s.referrals || 0)),
                maxDnaRef
              )}
            />
            {series.map((pt, idx) => {
              const total = (pt.dnaCards || 0) + (pt.referrals || 0);
              const x =
                series.length === 1
                  ? padX + plotW / 2
                  : padX + (idx / (series.length - 1)) * plotW;
              const y = padY + plotH - (total / maxDnaRef) * plotH;
              const isHov = hoveredIdx === idx;
              return (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isHov ? 5.8 : 3.4}
                    fill={isHov ? '#FF3D9A' : '#00E5FF'}
                    stroke="#080B16"
                    strokeWidth="1.2"
                  />
                  <text
                    x={x}
                    y={chartHeight - 2}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#94A3B8"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* User Growth Bar Chart (Electric Purple -> Gaming Blue) */}
        <div className="rounded-xl border border-[#9333EA]/30 bg-[#0E1326] p-4 space-y-3 shadow-[0_10px_28px_-16px_rgba(147,51,234,0.32)]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">
              {METRIC_LABELS.users[lang]}
            </span>
            <span className="font-mono-tabular text-[#C084FC] font-bold">
              +{series.reduce((acc, item) => acc + item.users, 0)}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-44 overflow-hidden"
            role="img"
            aria-label={METRIC_LABELS.users[lang]}
          >
            <defs>
              <linearGradient id="usersBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#9333EA" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const y = padY + plotH - t * plotH;
              return (
                <line
                  key={t}
                  x1={padX}
                  x2={padX + plotW}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 3"
                />
              );
            })}
            {series.map((pt, idx) => {
              const slotW = plotW / Math.max(1, series.length);
              const barW = Math.min(34, slotW * 0.54);
              const x = padX + idx * slotW + (slotW - barW) / 2;
              const h = Math.max(2, (pt.users / maxUsers) * plotH);
              const y = padY + plotH - h;
              const isHov = hoveredIdx === idx;
              return (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={4}
                    fill={isHov ? '#00E5FF' : 'url(#usersBarGrad)'}
                    opacity={isHov ? 1 : 0.9}
                  />
                  <text
                    x={x + barW / 2}
                    y={chartHeight - 2}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#94A3B8"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* FF & PUBG Checks Stacked Bar Chart (Gaming Blue / Cyan OK vs Hot Pink Failed) */}
        <div className="rounded-xl border border-[#2563EB]/30 bg-[#0E1326] p-4 space-y-3 shadow-[0_10px_28px_-16px_rgba(37,99,235,0.32)]">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#F8FAFC]">
              {METRIC_LABELS.checks[lang]}
            </span>
            <span className="font-mono-tabular text-[#60A5FA] font-bold">
              {series.reduce((acc, item) => acc + item.uidChecks, 0)} checks
            </span>
          </div>
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-44 overflow-hidden"
            role="img"
            aria-label={METRIC_LABELS.checks[lang]}
          >
            <defs>
              <linearGradient id="checksOkGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#00E5FF" />
                <stop offset="100%" stopColor="#2563EB" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((t) => {
              const y = padY + plotH - t * plotH;
              return (
                <line
                  key={t}
                  x1={padX}
                  x2={padX + plotW}
                  y1={y}
                  y2={y}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 3"
                />
              );
            })}
            {series.map((pt, idx) => {
              const slotW = plotW / Math.max(1, series.length);
              const barW = Math.min(34, slotW * 0.54);
              const x = padX + idx * slotW + (slotW - barW) / 2;
              const successH = (pt.uidSuccess / maxChecks) * plotH;
              const failH = (pt.uidFailed / maxChecks) * plotH;
              const ySuccess = padY + plotH - successH;
              const yFail = ySuccess - failH;
              return (
                <g
                  key={pt.label}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={ySuccess}
                    width={barW}
                    height={Math.max(1, successH)}
                    rx={3}
                    fill="url(#checksOkGrad)"
                  />
                  {pt.uidFailed > 0 && (
                    <rect
                      x={x}
                      y={yFail}
                      width={barW}
                      height={Math.max(2, failH)}
                      rx={3}
                      fill="#FF3D9A"
                    />
                  )}
                  <text
                    x={x + barW / 2}
                    y={chartHeight - 2}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#94A3B8"
                  >
                    {pt.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}
