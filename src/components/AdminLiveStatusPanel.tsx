import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  Loader2,
  RefreshCw,
  Server,
  Shield,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  AdminSystemStatusReport,
  ServiceLiveState,
  ServiceStatusNode,
} from '../types/krypton.ts';

interface AdminLiveStatusPanelProps {
  statusReport: AdminSystemStatusReport | null;
  checking: boolean;
  fetchFailed: boolean;
  lastClientCheckedAt: string | null;
  onRefreshLive: () => void;
  lang?: 'ar' | 'en' | 'fr';
}

function formatUtcShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const [date, timeFull] = d.toISOString().split('T');
  return `${date} ${timeFull.slice(0, 8)} UTC`;
}

function getStateVisual(state: ServiceLiveState) {
  switch (state) {
    case 'ONLINE':
      return {
        label: 'ONLINE',
        textClass: 'text-[#00E5FF]',
        borderClass: 'border-[#00E5FF]/40',
        bgClass: 'bg-[#00E5FF]/10',
        icon: CheckCircle2,
      };
    case 'DEGRADED':
      return {
        label: 'DEGRADED',
        textClass: 'text-amber-300',
        borderClass: 'border-amber-400/45',
        bgClass: 'bg-amber-500/10',
        icon: AlertTriangle,
      };
    case 'CHECKING':
      return {
        label: 'CHECKING',
        textClass: 'text-[#00FF87]',
        borderClass: 'border-[#00E5FF]/45',
        bgClass: 'bg-[#00E5FF]/12',
        icon: Loader2,
      };
    case 'OFFLINE':
    default:
      return {
        label: 'OFFLINE',
        textClass: 'text-[#00FF87]',
        borderClass: 'border-[#00FF87]/45',
        bgClass: 'bg-[#00FF87]/10',
        icon: XCircle,
      };
  }
}

function ProviderStatusCard({
  node,
  effectiveState,
  primary = false,
  lang = 'en',
}: {
  node: ServiceStatusNode;
  effectiveState: ServiceLiveState;
  primary?: boolean;
  lang?: 'ar' | 'en' | 'fr';
}) {
  const vis = getStateVisual(effectiveState);
  const StateIcon = vis.icon;

  const roleText =
    node.role === 'primary'
      ? lang === 'ar'
        ? 'المزوّد الأساسي'
        : 'PRIMARY PROVIDER'
      : node.role === 'core'
      ? lang === 'ar'
        ? 'خدمة أساسية'
        : 'CORE SERVICE'
      : lang === 'ar'
      ? 'مزوّد مكمّل (اختياري)'
      : 'SUPPLEMENTARY';

  const cardIcon =
    node.id === 'database'
      ? Database
      : node.id === 'backend'
      ? Activity
      : node.role === 'primary'
      ? Shield
      : Server;
  const CardIcon = cardIcon;

  return (
    <div
      className={`rounded-2xl p-4 flex flex-col gap-3 transition-all ${
        primary
          ? 'border border-[#00E5FF]/50 bg-gradient-to-br from-[#131A35] via-[#0E1326] to-[#080B16] shadow-[0_0_28px_-10px_rgba(0,229,255,0.40)] lg:col-span-2'
          : 'border border-[#00E5FF]/25 bg-[#0E1326]/95 hover:border-[#00E5FF]/50'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
              primary
                ? 'border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#00E5FF]'
                : 'border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00FF87]'
            }`}
          >
            <CardIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div
              className={`text-[10px] font-bold uppercase tracking-wider ${
                primary ? 'text-[#00E5FF]' : 'text-[#94A3B8]'
              }`}
            >
              {roleText}
            </div>
            <div className="text-sm font-bold text-[#F8FAFC] truncate">{node.name}</div>
            {node.endpointLabel && (
              <div className="text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                {node.endpointLabel}
              </div>
            )}
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold font-mono-tabular shrink-0 ${vis.bgClass} ${vis.borderClass} ${vis.textClass}`}
        >
          <StateIcon
            className={`h-3.5 w-3.5 ${effectiveState === 'CHECKING' ? 'animate-spin' : ''}`}
          />
          <span>{vis.label}</span>
        </span>
      </div>

      {/* Explicit Health vs Lookup separation for NexFF */}
      {node.id === 'nexff' && (
        <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
          <div className="rounded-lg border border-white/10 bg-[#080B16]/85 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[#94A3B8]">Health</span>
            <span
              className={
                node.healthStatus === 'ok'
                  ? 'text-[#00E5FF] font-bold'
                  : node.healthStatus === 'error'
                  ? 'text-[#00FF87] font-bold'
                  : 'text-amber-300'
              }
            >
              {node.healthStatus === 'ok'
                ? node.healthHttpStatus
                  ? `${node.healthHttpStatus} OK`
                  : 'OK'
                : node.healthStatus === 'error'
                ? 'FAIL'
                : 'UNTESTED'}
            </span>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#080B16]/85 px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[#94A3B8]">Lookup</span>
            <span
              className={
                node.lookupStatus === 'ok'
                  ? 'text-[#00E5FF] font-bold'
                  : node.lookupStatus === 'timeout'
                  ? 'text-amber-300 font-bold'
                  : node.lookupStatus === 'error'
                  ? 'text-[#00FF87] font-bold'
                  : 'text-[#94A3B8]'
              }
            >
              {node.lookupStatus === 'ok'
                ? 'OK'
                : node.lookupStatus === 'timeout'
                ? '504 TIMEOUT'
                : node.lookupStatus === 'error'
                ? node.httpStatus
                  ? `HTTP ${node.httpStatus}`
                  : 'ERROR'
                : 'UNTESTED'}
            </span>
          </div>
        </div>
      )}

      {/* Metrics row */}
      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tabular">
        <div className="rounded-lg border border-white/8 bg-[#080B16]/70 px-2.5 py-1.5">
          <div className="text-[10px] text-[#94A3B8]">
            {lang === 'ar' ? 'زمن الاستجابة' : 'Latency'}
          </div>
          <div className="text-[#F8FAFC] font-bold">
            {node.latencyMs !== null && node.latencyMs !== undefined
              ? `${node.latencyMs} ms`
              : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-white/8 bg-[#080B16]/70 px-2.5 py-1.5">
          <div className="text-[10px] text-[#94A3B8]">HTTP Status</div>
          <div className="text-[#F8FAFC] font-bold">
            {node.httpStatus !== null && node.httpStatus !== undefined
              ? node.httpStatus
              : '—'}
          </div>
        </div>
      </div>

      {/* Timestamps */}
      <div className="space-y-1 text-[11px] font-mono-tabular text-[#94A3B8] border-t border-white/8 pt-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-[#00E5FF]" />
            <span>{lang === 'ar' ? 'آخر فحص' : 'Last checked'}:</span>
          </span>
          <span className="text-[#E2E8F0]">{formatUtcShort(node.lastCheckedAt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-[#00E5FF]" />
            <span>{lang === 'ar' ? 'آخر اتصال ناجح' : 'Last connected'}:</span>
          </span>
          <span className="text-[#00E5FF]">{formatUtcShort(node.lastConnectedAt)}</span>
        </div>
      </div>

      {node.reason && effectiveState !== 'ONLINE' && (
        <div className="rounded-lg border border-white/10 bg-[#080B16]/90 px-3 py-2 text-[11px] text-[#CBD5E1] leading-snug">
          {node.reason}
        </div>
      )}
    </div>
  );
}

export function AdminLiveStatusPanel({
  statusReport,
  checking,
  fetchFailed,
  lastClientCheckedAt,
  onRefreshLive,
  lang = 'en',
}: AdminLiveStatusPanelProps) {
  const backendEffective: ServiceLiveState = fetchFailed
    ? 'OFFLINE'
    : checking && !statusReport
    ? 'CHECKING'
    : statusReport?.backend.status || 'CHECKING';

  const backendVis = getStateVisual(backendEffective);
  const BackendIcon = fetchFailed ? WifiOff : backendVis.icon;

  return (
    <section className="rounded-2xl border border-[#00E5FF]/30 bg-gradient-to-br from-[#0E1326] to-[#080B16] p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#00E5FF] shrink-0" />
            <h2 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
              {lang === 'ar'
                ? 'حالة الاتصال والمزوّدين المباشرة'
                : lang === 'fr'
                ? 'Statut en direct des services et fournisseurs'
                : 'Live Service & Independent Provider Status'}
            </h2>
          </div>
          <p className="text-[11px] text-[#94A3B8]">
            {lang === 'ar'
              ? 'فحص مستقل لكل خدمة: تعطل NexFF أو MobileVerso لا يؤثر أبداً على حالة AuraFFX.'
              : 'Each service is probed independently — NexFF or MobileVerso outages never downgrade AuraFFX.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold font-mono-tabular ${backendVis.bgClass} ${backendVis.borderClass} ${backendVis.textClass}`}
          >
            <BackendIcon
              className={`h-3.5 w-3.5 ${
                backendEffective === 'CHECKING' ? 'animate-spin' : ''
              }`}
            />
            <span>API LINK: {backendVis.label}</span>
          </span>

          <button
            type="button"
            onClick={onRefreshLive}
            disabled={checking}
            className="krypton-btn-neon min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>
              {checking
                ? lang === 'ar'
                  ? 'جاري الفحص...'
                  : 'CHECKING...'
                : lang === 'ar'
                ? 'فحص مباشر الآن'
                : 'Check Now'}
            </span>
          </button>
        </div>
      </div>

      {fetchFailed && (
        <div className="rounded-xl border border-[#00FF87]/45 bg-[#00FF87]/10 px-4 py-3 text-xs text-pink-200 flex items-center gap-2">
          <WifiOff className="h-4 w-4 shrink-0 text-[#00FF87]" />
          <span>
            {lang === 'ar'
              ? 'تعذّر الاتصال بخادم الإدارة (/api/admin/system-status). الحالة الحقيقية: OFFLINE.'
              : 'Failed to reach Admin Backend (/api/admin/system-status). Reporting genuine OFFLINE state.'}
          </span>
        </div>
      )}

      {statusReport ? (
        <div className="space-y-4">
          {/* Core Infrastructure */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
              {lang === 'ar' ? 'البنية الأساسية للمنصة' : 'Core Platform Infrastructure'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <ProviderStatusCard
                node={statusReport.backend}
                effectiveState={backendEffective}
                lang={lang}
              />
              <ProviderStatusCard
                node={statusReport.database}
                effectiveState={
                  fetchFailed
                    ? 'OFFLINE'
                    : checking
                    ? 'CHECKING'
                    : statusReport.database.status
                }
                lang={lang}
              />
            </div>
          </div>

          {/* Free Fire Providers (Isolated from PUBG) */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#00E5FF]">
              {lang === 'ar' ? 'مزودو Free Fire (معزول عن PUBG)' : 'Free Fire Providers'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <ProviderStatusCard
                node={statusReport.primaryProvider}
                effectiveState={
                  checking ? 'CHECKING' : statusReport.primaryProvider.status
                }
                primary
                lang={lang}
              />
              {statusReport.supplementaryProviders.map((prov) => (
                <ProviderStatusCard
                  key={prov.id}
                  node={prov}
                  effectiveState={checking ? 'CHECKING' : prov.status}
                  lang={lang}
                />
              ))}
            </div>
          </div>

          {/* PUBG Mobile Provider (Isolated from Free Fire) */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
              {lang === 'ar' ? 'مزود PUBG Mobile (معزول عن Free Fire)' : 'PUBG Mobile Provider'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <ProviderStatusCard
                node={statusReport.pubgProvider}
                effectiveState={
                  checking ? 'CHECKING' : statusReport.pubgProvider.status
                }
                lang={lang}
              />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#94A3B8]">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-xl border border-white/10 bg-[#080B16]/70 p-4 flex items-center gap-2.5"
            >
              <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
              <span>Checking service status...</span>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tabular text-[#94A3B8] pt-1 border-t border-white/8">
        <span>
          {lang === 'ar'
            ? 'آخر تحديث من المتصفح:'
            : 'Last UI sync:'}{' '}
          <span className="text-[#E2E8F0]">{formatUtcShort(lastClientCheckedAt)}</span>
        </span>
        <span>
          {lang === 'ar' ? 'التحديث التلقائي كل 30 ثانية' : 'Auto-polling every 30s'}
          {statusReport?.cacheHit ? ' · cached' : ''}
        </span>
      </div>
    </section>
  );
}
