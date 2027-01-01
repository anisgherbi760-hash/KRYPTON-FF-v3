import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Crosshair,
  Database,
  Globe,
  HardDrive,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Timer,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type {
  MusicTrackId,
  SupabaseDiagnosticStatus,
  SystemSettings,
} from '../types/krypton.ts';

interface AdminCentralSettingsPanelProps {
  authToken: string | null;
  lang: 'ar' | 'en' | 'fr';
  initialSettings: SystemSettings | null;
  supabaseConnected: boolean;
  supabaseDiag: SupabaseDiagnosticStatus | null;
  supabaseHealthMsg: string | null;
  onRunSupabaseCheck: () => Promise<void> | void;
  onSettingsSaved: (next: SystemSettings) => void;
  onToggleMaintenance: (enabled: boolean) => Promise<void>;
  onNavigateSection: (section: 'security' | 'providers' | 'pubg_providers' | 'ai_integrations') => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

type SettingsTabId =
  | 'general'
  | 'games'
  | 'api_performance'
  | 'ai_security'
  | 'maintenance'
  | 'display';

const NUMERIC_FIELDS: Array<keyof SystemSettings> = [
  'freeFireTimeoutMs',
  'freeFireCacheTtlSeconds',
  'freeFireRateLimitPerMin',
  'pubgTimeoutMs',
  'pubgCacheTtlSeconds',
  'pubgRateLimitPerMin',
  'globalApiTimeoutMs',
  'providerCircuitThreshold',
  'maxConcurrentChecks',
  'aiMaxTokens',
  'aiTimeoutMs',
  'defaultMusicVolume',
];

function serializeComparable(s: SystemSettings | null): string {
  if (!s) return '';
  const { updatedAt: _u, ...rest } = s;
  return JSON.stringify(rest);
}

export function AdminCentralSettingsPanel({
  authToken,
  lang,
  initialSettings,
  supabaseConnected,
  supabaseDiag,
  supabaseHealthMsg,
  onRunSupabaseCheck,
  onSettingsSaved,
  onToggleMaintenance,
  onNavigateSection,
  onNotice,
  onError,
}: AdminCentralSettingsPanelProps) {
  const isAr = lang === 'ar';
  const [saved, setSaved] = useState<SystemSettings | null>(initialSettings);
  const [draft, setDraft] = useState<SystemSettings | null>(initialSettings);
  const [supabaseConfigured, setSupabaseConfigured] = useState<boolean>(supabaseConnected);
  const [activeTab, setActiveTab] = useState<SettingsTabId>('general');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [togglingMaintenance, setTogglingMaintenance] = useState(false);
  const [checkingDb, setCheckingDb] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const loadAbortRef = useRef<AbortController | null>(null);
  const saveAbortRef = useRef<AbortController | null>(null);
  const onSettingsSavedRef = useRef(onSettingsSaved);

  useEffect(() => {
    onSettingsSavedRef.current = onSettingsSaved;
  }, [onSettingsSaved]);

  useEffect(() => {
    if (initialSettings && !saved) {
      setSaved(initialSettings);
      setDraft(initialSettings);
    }
  }, [initialSettings, saved]);

  useEffect(() => {
    return () => {
      loadAbortRef.current?.abort();
      saveAbortRef.current?.abort();
    };
  }, []);

  const isDirty = useMemo(
    () => Boolean(saved && draft && serializeComparable(saved) !== serializeComparable(draft)),
    [saved, draft]
  );

  const loadSettings = useCallback(async () => {
    loadAbortRef.current?.abort();
    const controller = new AbortController();
    loadAbortRef.current = controller;
    setLoading(true);
    setSaveError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/settings/system'), {
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        signal: controller.signal,
      });
      const parsed = await readJsonSafe<{
        system?: SystemSettings;
        supabaseConfigured?: boolean;
        error?: string;
      }>(res);
      if (controller.signal.aborted) return;
      if (!res.ok || !parsed.ok || !parsed.data?.system) {
        const msg = parsed.data?.error || parsed.error || `Failed to load settings (HTTP ${res.status}).`;
        setSaveError(msg);
        return;
      }
      setSaved(parsed.data.system);
      setDraft(parsed.data.system);
      if (typeof parsed.data.supabaseConfigured === 'boolean') {
        setSupabaseConfigured(parsed.data.supabaseConfigured);
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setSaveError(err instanceof Error ? err.message : 'Network error loading settings.');
    } finally {
      if (loadAbortRef.current === controller) {
        setLoading(false);
      }
    }
  }, [authToken]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const updateField = <K extends keyof SystemSettings>(key: K, value: SystemSettings[K]) => {
    setSaveError(null);
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleSave = async () => {
    if (!draft || saving || resetting) return;
    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;
    setSaving(true);
    setSaveError(null);
    try {
      const payload: Record<string, unknown> = { ...draft };
      for (const k of NUMERIC_FIELDS) {
        if (payload[k] !== undefined) {
          payload[k] = Number(payload[k]);
        }
      }
      const res = await fetch(apiUrl('/api/admin/settings/system'), {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ system: payload }),
        signal: controller.signal,
      });
      const parsed = await readJsonSafe<{
        system?: SystemSettings;
        supabaseConfigured?: boolean;
        details?: string[];
        error?: string;
      }>(res);
      if (controller.signal.aborted) return;
      if (!res.ok || !parsed.ok || !parsed.data?.system) {
        const detail = parsed.data?.details?.length ? ` (${parsed.data.details.join(', ')})` : '';
        const msg = (parsed.data?.error || parsed.error || `Save failed (HTTP ${res.status}).`) + detail;
        setSaveError(msg);
        onError(msg);
        return;
      }
      setSaved(parsed.data.system);
      setDraft(parsed.data.system);
      if (typeof parsed.data.supabaseConfigured === 'boolean') {
        setSupabaseConfigured(parsed.data.supabaseConfigured);
      }
      onSettingsSavedRef.current(parsed.data.system);
      onNotice(
        isAr
          ? 'تم حفظ جميع الإعدادات في قاعدة البيانات بنجاح.'
          : 'Central settings saved to the database.'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Failed to save settings.';
      setSaveError(msg);
      onError(msg);
    } finally {
      if (saveAbortRef.current === controller) {
        setSaving(false);
      }
    }
  };

  const handleReset = async () => {
    if (resetting || saving) return;
    saveAbortRef.current?.abort();
    const controller = new AbortController();
    saveAbortRef.current = controller;
    setResetting(true);
    setSaveError(null);
    try {
      const res = await fetch(apiUrl('/api/admin/settings/system/reset'), {
        method: 'POST',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
        signal: controller.signal,
      });
      const parsed = await readJsonSafe<{
        system?: SystemSettings;
        supabaseConfigured?: boolean;
        error?: string;
      }>(res);
      if (controller.signal.aborted) return;
      if (!res.ok || !parsed.ok || !parsed.data?.system) {
        const msg = parsed.data?.error || parsed.error || `Reset failed (HTTP ${res.status}).`;
        setSaveError(msg);
        onError(msg);
        return;
      }
      setSaved(parsed.data.system);
      setDraft(parsed.data.system);
      setConfirmResetOpen(false);
      onSettingsSavedRef.current(parsed.data.system);
      onNotice(
        isAr
          ? 'تمت استعادة الإعدادات الافتراضية وحفظها بنجاح.'
          : 'Default settings restored and persisted.'
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Failed to reset settings.';
      setSaveError(msg);
      onError(msg);
    } finally {
      if (saveAbortRef.current === controller) {
        setResetting(false);
      }
    }
  };

  const handleMaintenanceClick = async (enable: boolean) => {
    setTogglingMaintenance(true);
    setSaveError(null);
    try {
      await onToggleMaintenance(enable);
      await loadSettings();
    } finally {
      setTogglingMaintenance(false);
    }
  };

  const handleDbCheckClick = async () => {
    setCheckingDb(true);
    try {
      await onRunSupabaseCheck();
    } finally {
      setCheckingDb(false);
    }
  };

  if (!draft) {
    return (
      <div className="rounded-xl border border-white/10 bg-[#0E1326] p-8 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
        <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
        <span>{isAr ? 'جاري تحميل الإعدادات...' : 'Loading central settings...'}</span>
      </div>
    );
  }

  const tabs: Array<{ id: SettingsTabId; label: string; icon: typeof Globe }> = [
    { id: 'general', label: isAr ? 'عام والموقع' : 'General & Site', icon: Globe },
    { id: 'games', label: isAr ? 'Free Fire وPUBG' : 'Free Fire & PUBG', icon: Crosshair },
    { id: 'api_performance', label: isAr ? 'المزودون والأداء' : 'APIs, Cache & Limits', icon: Server },
    { id: 'ai_security', label: isAr ? 'الذكاء والأمان' : 'AI & Security', icon: Bot },
    { id: 'maintenance', label: isAr ? 'الصيانة وقاعدة البيانات' : 'Maintenance & DB', icon: Database },
    { id: 'display', label: isAr ? 'اللغة والعرض' : 'Language & Display', icon: Zap },
  ];

  return (
    <div className="space-y-5 text-xs max-w-5xl">
      {/* Header Status Strip */}
      <div className="rounded-xl border border-white/10 bg-[#0E1326] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-tabular">
          <span className={supabaseConfigured ? 'text-emerald-300' : 'text-amber-300'}>
            {supabaseConfigured
              ? isAr ? 'Supabase متصل ومفعّل' : 'Supabase configured'
              : isAr ? 'وضع التخزين المحلي (Local fallback)' : 'Local store fallback'}
          </span>
          <span className="text-[#475569]" aria-hidden="true">·</span>
          <span className="text-[#94A3B8]">
            {isAr ? 'آخر تحديث:' : 'Updated:'}{' '}
            {saved?.updatedAt ? formatAlgiersDateTime(saved.updatedAt, { includeTz: true }) : isAr ? 'الافتراضي' : 'Default'}
          </span>
          {isDirty && (
            <>
              <span className="text-[#475569]" aria-hidden="true">·</span>
              <span className="text-amber-300 font-semibold">
                {isAr ? 'تغييرات غير محفوظة' : 'Unsaved changes'}
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || saving}
            onClick={() => void loadSettings()}
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#E2E8F0] hover:border-white/25 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isAr ? 'إعادة تحميل' : 'Reload'}</span>
          </button>
          <button
            type="button"
            disabled={resetting || saving}
            onClick={() => setConfirmResetOpen(true)}
            className="min-h-[38px] rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs text-[#CBD5E1] hover:border-amber-400/50 hover:text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isAr ? 'استعادة الافتراضي' : 'Reset Defaults'}</span>
          </button>
          <button
            type="button"
            disabled={saving || !isDirty}
            onClick={() => void handleSave()}
            className="min-h-[38px] rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-bold text-[#080B16] hover:bg-[#33ECFF] disabled:opacity-45 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>{saving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : (isAr ? 'حفظ الإعدادات' : 'Save Settings')}</span>
          </button>
        </div>
      </div>

      {/* Save Error Banner with Retry */}
      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-red-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="break-words">{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => void (isDirty ? handleSave() : loadSettings())}
            className="min-h-[34px] rounded-lg border border-red-300/40 px-3 py-1 text-xs font-semibold hover:bg-red-500/20 cursor-pointer whitespace-nowrap"
          >
            {isAr ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-white/10">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[38px] px-3.5 py-2 rounded-t-lg text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[#0E1326] text-[#00E5FF] border-b-2 border-[#00E5FF]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/[0.03]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: General & Site */}
      {activeTab === 'general' && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="block font-semibold text-[#E2E8F0]">
                {isAr ? 'اسم المنصة' : 'Site Name'}
              </span>
              <input
                value={draft.siteName || ''}
                onChange={(e) => updateField('siteName', e.target.value)}
                maxLength={80}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="block font-semibold text-[#E2E8F0]">
                {isAr ? 'الوصف المختصر للموقع' : 'Site Tagline'}
              </span>
              <input
                value={draft.siteTagline || ''}
                onChange={(e) => updateField('siteTagline', e.target.value)}
                maxLength={160}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC] focus:border-[#00E5FF]/60 focus:outline-none"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-3">
            <h4 className="font-semibold text-[#F8FAFC]">
              {isAr ? 'تفعيل الأقسام العامة' : 'Public Section Visibility'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { key: 'registrationEnabled' as const, label: isAr ? 'تسجيل المستخدمين الجدد' : 'User Registration' },
                { key: 'freeFireEnabled' as const, label: isAr ? 'فاحص Free Fire' : 'Free Fire Checker' },
                { key: 'pubgEnabled' as const, label: isAr ? 'فاحص PUBG Mobile' : 'PUBG Mobile Checker' },
                { key: 'dnaEnabled' as const, label: isAr ? 'مولّد بطاقات DNA' : 'DNA Card Generator' },
                { key: 'aiEnabled' as const, label: isAr ? 'الذكاء الاصطناعي' : 'KRYPTON AI' },
                { key: 'complaintsEnabled' as const, label: isAr ? 'الشكاوى والدعم' : 'Complaints & Support' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer hover:border-[#00E5FF]/45"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(draft[item.key])}
                    onChange={(e) => updateField(item.key, e.target.checked)}
                    className="h-4 w-4 accent-[#00E5FF]"
                  />
                  <span className="text-[#F8FAFC]">{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Free Fire & PUBG */}
      {activeTab === 'games' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[#00E5FF]" />
                <h4 className="font-semibold text-[#F8FAFC]">
                  {isAr ? 'إعدادات فاحص Free Fire' : 'Free Fire Checker Settings'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('providers')}
                className="text-[11px] text-[#00E5FF] hover:underline cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'إدارة المزودين' : 'Manage Providers'}
              </button>
            </div>
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'مهلة الفحص (ms)' : 'Request Timeout (ms)'}</span>
                <input
                  type="number"
                  min={1500}
                  max={30000}
                  step={500}
                  value={draft.freeFireTimeoutMs ?? 8000}
                  onChange={(e) => updateField('freeFireTimeoutMs', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'مدة التخزين المؤقت (ثانية)' : 'Cache TTL (seconds)'}</span>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  step={30}
                  value={draft.freeFireCacheTtlSeconds ?? 300}
                  onChange={(e) => updateField('freeFireCacheTtlSeconds', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'حد الطلبات في الدقيقة' : 'Rate Limit (req/min)'}</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={draft.freeFireRateLimitPerMin ?? 30}
                  onChange={(e) => updateField('freeFireRateLimitPerMin', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-amber-300" />
                <h4 className="font-semibold text-[#F8FAFC]">
                  {isAr ? 'إعدادات فاحص PUBG (منفصل)' : 'PUBG Checker Settings (Isolated)'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => onNavigateSection('pubg_providers')}
                className="text-[11px] text-[#00E5FF] hover:underline cursor-pointer whitespace-nowrap"
              >
                {isAr ? 'مزودو PUBG' : 'PUBG Providers'}
              </button>
            </div>
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'مهلة الفحص (ms)' : 'Request Timeout (ms)'}</span>
                <input
                  type="number"
                  min={1500}
                  max={30000}
                  step={500}
                  value={draft.pubgTimeoutMs ?? 8000}
                  onChange={(e) => updateField('pubgTimeoutMs', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'مدة التخزين المؤقت (ثانية)' : 'Cache TTL (seconds)'}</span>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  step={30}
                  value={draft.pubgCacheTtlSeconds ?? 300}
                  onChange={(e) => updateField('pubgCacheTtlSeconds', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'حد الطلبات في الدقيقة' : 'Rate Limit (req/min)'}</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={draft.pubgRateLimitPerMin ?? 30}
                  onChange={(e) => updateField('pubgRateLimitPerMin', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: APIs, Timeouts, Cache & Performance */}
      {activeTab === 'api_performance' && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-[#CBD5E1] flex items-center gap-1.5">
                <Timer className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>{isAr ? 'المهلة الكلية للـ API (ms)' : 'Global API Timeout (ms)'}</span>
              </span>
              <input
                type="number"
                min={2000}
                max={45000}
                step={500}
                value={draft.globalApiTimeoutMs ?? 12000}
                onChange={(e) => updateField('globalApiTimeoutMs', Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#CBD5E1]">{isAr ? 'عتبة قاطع الدائرة (Circuit Threshold)' : 'Circuit Breaker Threshold'}</span>
              <input
                type="number"
                min={1}
                max={20}
                value={draft.providerCircuitThreshold ?? 3}
                onChange={(e) => updateField('providerCircuitThreshold', Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[#CBD5E1]">{isAr ? 'الحد الأقصى للفحوصات المتزامنة' : 'Max Concurrent Checks'}</span>
              <input
                type="number"
                min={1}
                max={25}
                value={draft.maxConcurrentChecks ?? 5}
                onChange={(e) => updateField('maxConcurrentChecks', Number(e.target.value))}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/10">
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.providerFailoverEnabled)}
                onChange={(e) => updateField('providerFailoverEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC]">{isAr ? 'تفعيل التبديل التلقائي (Failover)' : 'Automatic Failover'}</span>
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.cacheEnabled)}
                onChange={(e) => updateField('cacheEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC] flex items-center gap-1.5">
                <HardDrive className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>{isAr ? 'تفعيل التخزين المؤقت' : 'Enable Caching'}</span>
              </span>
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.lazyLoadAdminPanels)}
                onChange={(e) => updateField('lazyLoadAdminPanels', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC]">{isAr ? 'التحميل الكسول لأقسام الإدارة' : 'Lazy Load Admin Panels'}</span>
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: AI & Security */}
      {activeTab === 'ai_security' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-semibold text-[#F8FAFC] flex items-center gap-2">
                <Bot className="h-4 w-4 text-[#00E5FF]" />
                <span>{isAr ? 'إعدادات الذكاء الاصطناعي (للمدير فقط)' : 'AI Settings (Admin Only)'}</span>
              </h4>
              <button
                type="button"
                onClick={() => onNavigateSection('ai_integrations')}
                className="text-[11px] text-[#00E5FF] hover:underline cursor-pointer"
              >
                {isAr ? 'تكاملات AI' : 'AI Integrations'}
              </button>
            </div>
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.aiEnabled)}
                onChange={(e) => updateField('aiEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC]">{isAr ? 'تفعيل مساعد الذكاء الاصطناعي' : 'Enable AI Assistant'}</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'أقصى Tokens' : 'Max Tokens'}</span>
                <input
                  type="number"
                  min={128}
                  max={4096}
                  step={64}
                  value={draft.aiMaxTokens ?? 1024}
                  onChange={(e) => updateField('aiMaxTokens', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[#CBD5E1]">{isAr ? 'مهلة AI (ms)' : 'AI Timeout (ms)'}</span>
                <input
                  type="number"
                  min={3000}
                  max={60000}
                  step={1000}
                  value={draft.aiTimeoutMs ?? 15000}
                  onChange={(e) => updateField('aiTimeoutMs', Number(e.target.value))}
                  className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 font-mono-tabular text-[#F8FAFC]"
                />
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
            <h4 className="font-semibold text-[#F8FAFC] flex items-center gap-2">
              <Lock className="h-4 w-4 text-emerald-300" />
              <span>{isAr ? 'الأمان والحماية' : 'Security & Protection'}</span>
            </h4>
            <p className="text-[#94A3B8] leading-relaxed">
              {isAr
                ? 'تُدار مفاتيح API وservice_role حصرياً على الخادم عبر AES-256-GCM. تم فصل إعدادات حظر VPN وحدود الطلبات وسجلات الأمان في مركز الأمان لمنع التكرار.'
                : 'API keys and service_role stay strictly server-side with AES-256-GCM encryption. VPN blocking, IP bans, and security audits live in the Security Center.'}
            </p>
            <button
              type="button"
              onClick={() => onNavigateSection('security')}
              className="min-h-[38px] rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-2 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
            >
              {isAr ? 'فتح مركز الأمان والحماية' : 'Open Security Center'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 5: Maintenance & Database */}
      {activeTab === 'maintenance' && (
        <div className="space-y-4">
          <div
            className={`rounded-xl border p-5 space-y-4 ${
              draft.maintenanceMode
                ? 'border-amber-400/50 bg-amber-950/20'
                : 'border-emerald-400/35 bg-emerald-950/10'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {draft.maintenanceMode ? (
                  <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="h-5 w-5 text-emerald-300 shrink-0 mt-0.5" />
                )}
                <div>
                  <h4 className="font-semibold text-sm text-[#F8FAFC]">
                    {draft.maintenanceMode
                      ? isAr ? 'وضع الصيانة نشط حالياً' : 'Maintenance Mode is ACTIVE'
                      : isAr ? 'المنصة متاحة للزوار' : 'Platform is Live'}
                  </h4>
                  <p className="text-[#94A3B8] mt-1">
                    {draft.maintenanceMode
                      ? isAr ? 'الزوار يرون رسالة الصيانة، والمشرفون فقط يدخلون.' : 'Public visitors see the maintenance notice; admins retain access.'
                      : isAr ? 'جميع الخدمات المفعّلة متاحة للزوار بشكل طبيعي.' : 'All enabled services are accessible to public users.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={togglingMaintenance}
                onClick={() => void handleMaintenanceClick(!draft.maintenanceMode)}
                className={`min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer whitespace-nowrap ${
                  draft.maintenanceMode
                    ? 'bg-emerald-500 text-black hover:bg-emerald-400'
                    : 'bg-amber-500 text-black hover:bg-amber-400'
                }`}
              >
                {togglingMaintenance && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {draft.maintenanceMode
                    ? isAr ? 'تعطيل الصيانة (تشغيل الموقع)' : 'Disable Maintenance'
                    : isAr ? 'تفعيل وضع الصيانة' : 'Enable Maintenance'}
                </span>
              </button>
            </div>

            <label className="block space-y-1.5 pt-2 border-t border-white/10">
              <span className="text-[#CBD5E1]">{isAr ? 'رسالة الصيانة للزوار' : 'Public Maintenance Message'}</span>
              <input
                value={draft.maintenanceMessage}
                onChange={(e) => updateField('maintenanceMessage', e.target.value)}
                maxLength={500}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-xs text-[#F8FAFC]"
              />
            </label>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-[#E2E8F0]" />
                <div>
                  <div className="font-semibold text-[#F8FAFC]">
                    {isAr ? 'تشخيص اتصال Supabase والجداول (قراءة فقط)' : 'Supabase Connection & Schema Diagnostics'}
                  </div>
                  <div className="text-[#94A3B8] font-mono-tabular">
                    {supabaseHealthMsg ||
                      (supabaseConfigured
                        ? isAr ? 'مُهيّأ — اضغط للفحص الحي' : 'Configured — click to run live check'
                        : isAr ? 'يعمل على التخزين المحلي الاحتياطي' : 'Running on local fallback')}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={checkingDb}
                onClick={() => void handleDbCheckClick()}
                className="min-h-[38px] rounded-lg border border-white/20 px-4 py-2 text-[#E2E8F0] hover:border-[#00E5FF] inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {checkingDb && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{isAr ? 'فحص الاتصال' : 'Run Check'}</span>
              </button>
            </div>

            {supabaseDiag && (
              <div className="rounded-lg border border-white/10 bg-[#080B16] p-3 space-y-1.5 font-mono-tabular text-[11px]">
                <div>
                  Status: <strong className="text-[#E2E8F0]">{supabaseDiag.status}</strong> · Latency:{' '}
                  {supabaseDiag.latencyMs ?? '-'}ms · Storage Bucket:{' '}
                  {supabaseDiag.storageBucketOk === null
                    ? 'N/A'
                    : supabaseDiag.storageBucketOk
                    ? 'OK'
                    : 'Missing/Inaccessible'}
                </div>
                {supabaseDiag.missingEnvVars.length > 0 && (
                  <div className="text-amber-300">Missing Env: {supabaseDiag.missingEnvVars.join(', ')}</div>
                )}
                {supabaseDiag.missingTables.length > 0 && (
                  <div className="text-red-300">Missing Tables: {supabaseDiag.missingTables.join(', ')}</div>
                )}
                {supabaseDiag.details && <div className="text-[#94A3B8]">{supabaseDiag.details}</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: Language & Display */}
      {activeTab === 'display' && (
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-[#CBD5E1]">{isAr ? 'اللغة الافتراضية' : 'Default Language'}</span>
              <select
                value={draft.defaultLanguage || 'ar'}
                onChange={(e) => updateField('defaultLanguage', e.target.value as 'ar' | 'en' | 'fr')}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]"
              >
                <option value="ar">العربية (AR)</option>
                <option value="en">English (EN)</option>
                <option value="fr">Français (FR)</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-[#CBD5E1]">{isAr ? 'المظهر الافتراضي' : 'Default Theme'}</span>
              <select
                value={draft.defaultTheme || 'dark'}
                onChange={(e) => updateField('defaultTheme', e.target.value as 'dark' | 'light')}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]"
              >
                <option value="dark">{isAr ? 'داكن (Dark)' : 'Dark'}</option>
                <option value="light">{isAr ? 'فاتح (Light)' : 'Light'}</option>
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-[#CBD5E1]">{isAr ? 'المقطع الموسيقي الافتراضي' : 'Default Audio Track'}</span>
              <select
                value={draft.defaultMusicTrack}
                onChange={(e) => updateField('defaultMusicTrack', e.target.value as MusicTrackId)}
                className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2.5 text-[#F8FAFC]"
              >
                <option value="cyber_pulse">Cyber Pulse</option>
                <option value="tactical_night">Tactical Night</option>
                <option value="obsidian_chill">Obsidian Chill</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.reducedMotionDefault)}
                onChange={(e) => updateField('reducedMotionDefault', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC]">{isAr ? 'تقليل الحركات افتراضياً (أداء أعلى)' : 'Reduced Motion Default'}</span>
            </label>
            <label className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#080B16] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.musicEnabled)}
                onChange={(e) => updateField('musicEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#00E5FF]"
              />
              <span className="text-[#F8FAFC]">{isAr ? 'تفعيل الموسيقى الخلفية' : 'Enable Background Music'}</span>
            </label>
          </div>
        </div>
      )}

      {/* Reset Defaults Confirmation Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-[#0E1326] p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
                  {isAr ? 'تأكيد استعادة الإعدادات الافتراضية' : 'Confirm Reset to Defaults'}
                </h4>
                <p className="mt-1 text-xs text-[#CBD5E1] leading-relaxed">
                  {isAr
                    ? 'سيتم إعادة ضبط قيم الإعدادات العامة والمهل والحدود إلى القيم الافتراضية دون حذف أي مستخدمين أو مزودين أو سجلات.'
                    : 'This resets general settings, timeouts, and limits to safe defaults without deleting users, providers, or logs.'}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[40px] rounded-xl border border-white/15 px-4 py-2 text-xs text-[#CBD5E1] disabled:opacity-50 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleReset()}
                className="min-h-[40px] rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{resetting ? (isAr ? 'جاري الاستعادة...' : 'Resetting...') : (isAr ? 'نعم، استعادة' : 'Confirm Reset')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
