import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Compass,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.ts';
import type {
  ApiAuthType,
  ApiHttpMethod,
  ApiManagerOverview,
  ApiRegionCode,
  ApiResponseMapping,
  ProviderAlertEntry,
  ProviderDiscoveryResult,
  ProviderMonitoringConfig,
} from '../types/krypton.ts';

interface ProviderDiscoverySectionProps {
  authToken: string | null;
  monitoring?: ProviderMonitoringConfig;
  alerts?: ProviderAlertEntry[];
  onManagerUpdated: (next: ApiManagerOverview) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string | null) => void;
  onImportDiscovered?: (payload: {
    baseUrl: string;
    endpoint: string;
    httpMethod: ApiHttpMethod;
    authType: ApiAuthType;
    authParamName: string;
    apiKey: string;
    headersJson: string;
    uidParam: string;
    regionParam: string;
    extraParamsJson: string;
    testUid: string;
    region: ApiRegionCode;
    mapping: ApiResponseMapping;
  }) => void;
}

const REGIONS: ApiRegionCode[] = [
  'AUTO',
  'ME',
  'IND',
  'BD',
  'BR',
  'EU',
  'ID',
  'SG',
  'TH',
];

const LABELS = {
  ar: {
    discoveryTitle: 'محرك اكتشاف مزوّدي Free Fire API',
    discoverySub:
      'افحص أي رابط API حقيقي بأمان، حلّل استجابة JSON، واكتشف حقول اللاعب تلقائياً قبل إضافته.',
    discoverBtn: 'فحص واكتشاف المزوّد',
    discovering: 'جارٍ الاكتشاف...',
    compatible: 'متوافق — بيانات لاعب حقيقية',
    incompatible: 'غير متوافق',
    importBtn: 'تحويل إلى مزوّد جديد',
    mappingTitle: 'تعيين الحقول الأساسية المكتشفة',
    previewTitle: 'معاينة الاستجابة المنقّاة من الأسرار',
    monitoringTitle: 'المراقبة التلقائية على الخادم والتنبيهات',
    monitoringSub: 'تعمل المراقبة على الخادم فقط بفاصل آمن (5–180 دقيقة) لاكتشاف التوقف والبطء وتغيّر بنية JSON.',
    enableMon: 'تفعيل المراقبة الدورية',
    intervalLabel: 'الفاصل (دقيقة)',
    uidLabel: 'UID الاختباري',
    saveMon: 'حفظ الإعدادات',
    runNow: 'فحص الآن',
    running: 'جارٍ الفحص...',
    lastRun: 'آخر فحص',
    nextRun: 'الفحص القادم',
    alertsTitle: 'تنبيهات المزوّدين',
    ackBtn: 'إقرار',
    noAlerts: 'لا توجد تنبيهات غير مقروءة حالياً.',
    authOk: 'مصادقة صالحة',
    authFail: 'فشل المصادقة',
    regionOk: 'منطقة مدعومة',
    regionFail: 'منطقة غير مدعومة',
  },
  en: {
    discoveryTitle: 'Free Fire API Provider Discovery Engine',
    discoverySub:
      'Safely probe any external API endpoint, analyze JSON structure, and auto-map real player fields before adding.',
    discoverBtn: 'Discover & Analyze',
    discovering: 'Discovering...',
    compatible: 'Compatible — Real Player Data',
    incompatible: 'Not Compatible',
    importBtn: 'Create Provider From Discovery',
    mappingTitle: 'Discovered Core Field Mapping',
    previewTitle: 'Sanitized Response Preview (Secrets Redacted)',
    monitoringTitle: 'Server-Side Monitoring & Alerts',
    monitoringSub:
      'Runs exclusively on the server with safe intervals (5–180 min) to detect outages, slowness, and JSON drift.',
    enableMon: 'Enable Periodic Monitoring',
    intervalLabel: 'Interval (min)',
    uidLabel: 'Test UID',
    saveMon: 'Save Monitor',
    runNow: 'Run Check Now',
    running: 'Checking...',
    lastRun: 'Last Run',
    nextRun: 'Next Run',
    alertsTitle: 'Provider Alerts',
    ackBtn: 'Acknowledge',
    noAlerts: 'No unacknowledged alerts.',
    authOk: 'Auth Verified',
    authFail: 'Auth Failed',
    regionOk: 'Region Supported',
    regionFail: 'Region Unsupported',
  },
  fr: {
    discoveryTitle: 'Moteur de découverte de fournisseurs API Free Fire',
    discoverySub:
      'Testez en toute sécurité une API externe, analysez le JSON et associez automatiquement les champs joueur.',
    discoverBtn: 'Découvrir et analyser',
    discovering: 'Analyse...',
    compatible: 'Compatible — Données joueur réelles',
    incompatible: 'Incompatible',
    importBtn: 'Ajouter ce fournisseur',
    mappingTitle: 'Correspondance des champs détectés',
    previewTitle: 'Aperçu JSON nettoyé (secrets masqués)',
    monitoringTitle: 'Surveillance serveur et alertes',
    monitoringSub:
      'Exécutée sur le serveur (5–180 min) pour détecter pannes, lenteurs et dérives JSON.',
    enableMon: 'Activer la surveillance',
    intervalLabel: 'Intervalle (min)',
    uidLabel: 'UID de test',
    saveMon: 'Enregistrer',
    runNow: 'Vérifier maintenant',
    running: 'Vérification...',
    lastRun: 'Dernière vérif.',
    nextRun: 'Prochaine vérif.',
    alertsTitle: 'Alertes fournisseurs',
    ackBtn: 'Acquitter',
    noAlerts: 'Aucune alerte active.',
    authOk: 'Auth vérifiée',
    authFail: 'Échec Auth',
    regionOk: 'Région supportée',
    regionFail: 'Région non supportée',
  },
} as const;

const CORE_MAP_KEYS: Array<{ key: keyof ApiResponseMapping; label: string }> = [
  { key: 'nicknamePath', label: 'nickname' },
  { key: 'levelPath', label: 'level' },
  { key: 'likesPath', label: 'likes' },
  { key: 'regionPath', label: 'region' },
  { key: 'rankPath', label: 'rank' },
  { key: 'csRankPath', label: 'csRank' },
  { key: 'guildNamePath', label: 'guildName' },
  { key: 'avatarUrlPath', label: 'avatar' },
];

export function ProviderDiscoverySection({
  authToken,
  monitoring,
  alerts = [],
  onManagerUpdated,
  onNotice,
  onError,
  onImportDiscovered,
}: ProviderDiscoverySectionProps) {
  const { lang, theme } = useI18n();
  const L = LABELS[lang] || LABELS.en;
  const isLight = theme === 'light';

  const cardCls = isLight
    ? 'rounded-xl border border-slate-300 bg-white p-5 space-y-4 text-slate-900'
    : 'rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-[#F8FAFC]';
  const inputCls = isLight
    ? 'w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900'
    : 'w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC]';
  const mutedCls = isLight ? 'text-slate-500' : 'text-[#94A3B8]';

  // Discovery form state
  const [openDiscovery, setOpenDiscovery] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [endpoint, setEndpoint] = useState('/api/player');
  const [httpMethod, setHttpMethod] = useState<ApiHttpMethod>('GET');
  const [authType, setAuthType] = useState<ApiAuthType>('none');
  const [authParamName, setAuthParamName] = useState('X-API-Key');
  const [apiKey, setApiKey] = useState('');
  const [headersJson, setHeadersJson] = useState('');
  const [uidParam, setUidParam] = useState('uid');
  const [regionParam, setRegionParam] = useState('region');
  const [extraParamsJson, setExtraParamsJson] = useState('');
  const [testUid, setTestUid] = useState('1633864660');
  const [region, setRegion] = useState<ApiRegionCode>('IND');
  const [discovering, setDiscovering] = useState(false);
  const [result, setResult] = useState<ProviderDiscoveryResult | null>(null);
  const [customMapping, setCustomMapping] = useState<ApiResponseMapping>({
    nicknamePath: 'nickname',
  });

  // Monitoring state
  const [monEnabled, setMonEnabled] = useState<boolean>(Boolean(monitoring?.enabled));
  const [monInterval, setMonInterval] = useState<number>(monitoring?.intervalMinutes ?? 15);
  const [monUid, setMonUid] = useState<string>(monitoring?.testUid || '1633864660');
  const [monBusy, setMonBusy] = useState<'save' | 'run' | string | null>(null);

  const handleDiscover = async (e: React.FormEvent) => {
    e.preventDefault();
    onError(null);
    let parsedHeaders: Record<string, string> = {};
    let parsedExtra: Record<string, string> = {};
    try {
      if (headersJson.trim()) parsedHeaders = JSON.parse(headersJson) as Record<string, string>;
      if (extraParamsJson.trim()) parsedExtra = JSON.parse(extraParamsJson) as Record<string, string>;
    } catch {
      onError('صيغة JSON الخاصة بالـ Headers أو Extra Params غير صحيحة.');
      return;
    }

    setDiscovering(true);
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/discover'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          baseUrl: baseUrl.trim(),
          endpoint: endpoint.trim(),
          httpMethod,
          authType,
          authParamName: authParamName.trim() || undefined,
          apiKey: apiKey.trim() || undefined,
          headers: parsedHeaders,
          uidParam: uidParam.trim() || 'uid',
          regionParam: regionParam.trim() || undefined,
          extraParams: parsedExtra,
          testUid: testUid.trim(),
          region,
          timeoutMs: 8000,
        }),
      });
      const parsed = await readJsonSafe<{ discovery?: ProviderDiscoveryResult; error?: string }>(res);
      if (!parsed.data?.discovery) {
        onError(parsed.error || 'تعذّر تنفيذ اكتشاف المزوّد.');
        return;
      }
      setResult(parsed.data.discovery);
      setCustomMapping(parsed.data.discovery.suggestedMapping || { nicknamePath: 'nickname' });
      if (parsed.data.discovery.compatible) {
        onNotice(parsed.data.discovery.message);
      } else {
        onError(parsed.data.discovery.message);
      }
    } finally {
      setDiscovering(false);
    }
  };

  const handleSaveMonitoring = async () => {
    onError(null);
    setMonBusy('save');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/monitoring'), {
        method: 'PUT',
        cache: 'no-store',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        credentials: 'include',
        body: JSON.stringify({
          enabled: monEnabled,
          intervalMinutes: Math.min(180, Math.max(5, Number(monInterval) || 15)),
          testUid: monUid.trim(),
        }),
      });
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview; error?: string }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر حفظ إعدادات المراقبة.');
        return;
      }
      onManagerUpdated(parsed.data.manager);
      onNotice('تم حفظ إعدادات المراقبة على الخادم.');
    } finally {
      setMonBusy(null);
    }
  };

  const handleRunMonitoringNow = async () => {
    onError(null);
    setMonBusy('run');
    try {
      const res = await fetch(apiUrl('/api/admin/api-manager/monitoring/run'), {
        method: 'POST',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
        credentials: 'include',
      });
      const parsed = await readJsonSafe<{
        checkedCount?: number;
        manager?: ApiManagerOverview;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.manager) {
        onError(parsed.error || 'تعذّر تشغيل الفحص الدوري.');
        return;
      }
      onManagerUpdated(parsed.data.manager);
      onNotice(`اكتمل الفحص الدوري على الخادم (${parsed.data.checkedCount ?? 0} مزوّد).`);
    } finally {
      setMonBusy(null);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    setMonBusy(`ack:${alertId}`);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/api-manager/alerts/${encodeURIComponent(alertId)}/ack`),
        {
          method: 'POST',
          cache: 'no-store',
          headers: getAuthHeaders(authToken),
          credentials: 'include',
        }
      );
      const parsed = await readJsonSafe<{ manager?: ApiManagerOverview }>(res);
      if (parsed.ok && parsed.data?.manager) {
        onManagerUpdated(parsed.data.manager);
      }
    } finally {
      setMonBusy(null);
    }
  };

  const activeAlerts = alerts.filter((a) => !a.acknowledged);

  return (
    <div className="space-y-4">
      {/* Server-Side Monitoring & Alerts */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Activity className="h-4 w-4 text-[#00E5FF] mt-0.5 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold">{L.monitoringTitle}</h4>
              <p className={`text-[11px] ${mutedCls}`}>{L.monitoringSub}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono-tabular">
            <button
              type="button"
              disabled={monBusy === 'run'}
              onClick={() => void handleRunMonitoringNow()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 disabled:opacity-50 cursor-pointer"
            >
              {monBusy === 'run' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              {monBusy === 'run' ? L.running : L.runNow}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end font-mono-tabular">
          <label className="flex items-center gap-2 cursor-pointer py-2">
            <input
              type="checkbox"
              checked={monEnabled}
              onChange={(e) => setMonEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#00E5FF]"
            />
            <span className="text-xs font-semibold">{L.enableMon}</span>
          </label>
          <div>
            <span className={`block text-[10px] mb-1 ${mutedCls}`}>{L.intervalLabel}</span>
            <input
              type="number"
              min={5}
              max={180}
              value={monInterval}
              onChange={(e) => setMonInterval(Number(e.target.value))}
              className={inputCls}
            />
          </div>
          <div>
            <span className={`block text-[10px] mb-1 ${mutedCls}`}>{L.uidLabel}</span>
            <input
              type="text"
              value={monUid}
              onChange={(e) => setMonUid(e.target.value.replace(/\D/g, '').slice(0, 15))}
              className={inputCls}
            />
          </div>
          <button
            type="button"
            disabled={monBusy === 'save'}
            onClick={() => void handleSaveMonitoring()}
            className="rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer"
          >
            {monBusy === 'save' ? '...' : L.saveMon}
          </button>
        </div>

        <div className={`flex flex-wrap gap-4 text-[11px] font-mono-tabular ${mutedCls}`}>
          <span>
            {L.lastRun}:{' '}
            {monitoring?.lastRunAt ? monitoring.lastRunAt.slice(0, 19).replace('T', ' ') : '—'}
          </span>
          <span>
            {L.nextRun}:{' '}
            {monitoring?.nextRunAt ? monitoring.nextRunAt.slice(0, 19).replace('T', ' ') : '—'}
          </span>
        </div>

        {/* Active Alerts */}
        <div className="space-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <Bell className="h-3.5 w-3.5 text-amber-300" />
            <span>
              {L.alertsTitle} ({activeAlerts.length})
            </span>
          </div>
          {activeAlerts.length === 0 ? (
            <p className={`text-[11px] ${mutedCls}`}>{L.noAlerts}</p>
          ) : (
            <div className="space-y-1.5 max-h-44 overflow-y-auto">
              {activeAlerts.slice(0, 10).map((alert) => (
                <div
                  key={alert.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-[11px] font-mono-tabular ${
                    alert.severity === 'critical'
                      ? 'border-red-400/40 bg-red-500/10 text-red-200'
                      : alert.severity === 'warning'
                      ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                      : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{alert.message}</span>
                  </div>
                  <button
                    type="button"
                    disabled={monBusy === `ack:${alert.id}`}
                    onClick={() => void handleAckAlert(alert.id)}
                    className="rounded border border-white/20 px-2 py-0.5 text-[10px] hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    {L.ackBtn}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Provider Discovery Engine */}
      <div className={cardCls}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Compass className="h-4 w-4 text-[#00E5FF] mt-0.5 shrink-0" />
            <div>
              <h4 className="font-display text-sm font-bold">{L.discoveryTitle}</h4>
              <p className={`text-[11px] ${mutedCls}`}>{L.discoverySub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpenDiscovery((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-3 py-1.5 text-[11px] font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
          >
            <Compass className="h-3.5 w-3.5" />
            {openDiscovery ? '−' : '+'} {L.discoverBtn}
          </button>
        </div>

        {openDiscovery && (
          <form onSubmit={(e) => void handleDiscover(e)} className="space-y-3 border-t border-white/10 pt-4 font-mono-tabular">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Base URL (HTTPS)</span>
                <input
                  type="url"
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://example-ff-api.com"
                  className={inputCls}
                />
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Endpoint Path</span>
                <input
                  type="text"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="/api/player"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>HTTP Method</span>
                <select
                  value={httpMethod}
                  onChange={(e) => setHttpMethod(e.target.value as ApiHttpMethod)}
                  className={inputCls}
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                </select>
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Auth Type</span>
                <select
                  value={authType}
                  onChange={(e) => setAuthType(e.target.value as ApiAuthType)}
                  className={inputCls}
                >
                  <option value="none">None</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="header">Custom Header</option>
                  <option value="query">Query API Key</option>
                </select>
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Test UID</span>
                <input
                  type="text"
                  required
                  value={testUid}
                  onChange={(e) => setTestUid(e.target.value.replace(/\D/g, '').slice(0, 15))}
                  className={inputCls}
                />
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Region</span>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value as ApiRegionCode)}
                  className={inputCls}
                >
                  {REGIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {authType !== 'none' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(authType === 'header' || authType === 'query') && (
                  <div>
                    <span className={`block text-[10px] mb-1 ${mutedCls}`}>
                      {authType === 'header' ? 'Header Name' : 'Query Param Name'}
                    </span>
                    <input
                      type="text"
                      value={authParamName}
                      onChange={(e) => setAuthParamName(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                )}
                <div>
                  <span className={`block text-[10px] mb-1 ${mutedCls}`}>API Key / Bearer Token</span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="••••••"
                    className={inputCls}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>UID Param</span>
                <input value={uidParam} onChange={(e) => setUidParam(e.target.value)} className={inputCls} />
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Region Param</span>
                <input value={regionParam} onChange={(e) => setRegionParam(e.target.value)} className={inputCls} />
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Custom Headers (JSON)</span>
                <input
                  value={headersJson}
                  onChange={(e) => setHeadersJson(e.target.value)}
                  placeholder='{"x-custom":"val"}'
                  className={inputCls}
                />
              </div>
              <div>
                <span className={`block text-[10px] mb-1 ${mutedCls}`}>Extra Params (JSON)</span>
                <input
                  value={extraParamsJson}
                  onChange={(e) => setExtraParamsJson(e.target.value)}
                  placeholder='{"lang":"en"}'
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={discovering}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-[#38EEFF] disabled:opacity-50 cursor-pointer"
              >
                {discovering ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5" />}
                {discovering ? L.discovering : L.discoverBtn}
              </button>
              <span className={`inline-flex items-center gap-1 text-[10px] ${mutedCls}`}>
                <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
                HTTPS & safe outbound checks enforced
              </span>
            </div>

            {result && (
              <div className="space-y-3 rounded-xl border border-white/10 bg-[#080B16]/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    {result.compatible ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-400" />
                    )}
                    <span className={result.compatible ? 'text-emerald-300' : 'text-red-300'}>
                      {result.compatible ? L.compatible : L.incompatible} · {result.statusLabel}
                    </span>
                  </div>
                  <div className={`flex flex-wrap gap-2 text-[10px] ${mutedCls}`}>
                    <span>HTTP {result.httpStatus}</span>
                    <span>{result.latencyMs}ms</span>
                    <span>{result.authVerified ? L.authOk : L.authFail}</span>
                    <span>{result.regionSupported ? L.regionOk : L.regionFail}</span>
                  </div>
                </div>

                <p className="text-[11px]">{result.message}</p>

                {result.discoveredFields.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-[#00E5FF]">{L.mappingTitle}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                      {CORE_MAP_KEYS.map(({ key, label }) => (
                        <div key={key}>
                          <span className={`block text-[10px] mb-0.5 ${mutedCls}`}>{label}</span>
                          <select
                            value={(customMapping[key] as string) || ''}
                            onChange={(e) =>
                              setCustomMapping((prev) => ({
                                ...prev,
                                [key]: e.target.value || undefined,
                              }))
                            }
                            className={inputCls}
                          >
                            <option value="">—</option>
                            {result.discoveredFields.map((f) => (
                              <option key={f.path} value={f.path}>
                                {f.path} ({f.type})
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {result.sanitizedResponsePreview && (
                  <div className="space-y-1">
                    <div className={`text-[10px] font-bold ${mutedCls}`}>{L.previewTitle}</div>
                    <pre className="max-h-48 overflow-auto rounded-lg border border-white/10 bg-black/40 p-3 text-[10px] text-emerald-200 whitespace-pre-wrap break-all">
                      {typeof result.sanitizedResponsePreview === 'string'
                        ? result.sanitizedResponsePreview
                        : JSON.stringify(result.sanitizedResponsePreview, null, 2)}
                    </pre>
                  </div>
                )}

                {result.compatible && onImportDiscovered && (
                  <button
                    type="button"
                    onClick={() =>
                      onImportDiscovered({
                        baseUrl: baseUrl.trim(),
                        endpoint: endpoint.trim(),
                        httpMethod,
                        authType,
                        authParamName: authParamName.trim(),
                        apiKey,
                        headersJson,
                        uidParam: uidParam.trim() || 'uid',
                        regionParam: regionParam.trim(),
                        extraParamsJson,
                        testUid: testUid.trim(),
                        region,
                        mapping: customMapping,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-[#080B16] hover:bg-emerald-400 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {L.importBtn}
                  </button>
                )}
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
