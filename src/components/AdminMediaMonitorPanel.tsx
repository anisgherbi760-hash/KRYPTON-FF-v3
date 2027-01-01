import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cpu,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import type {
  AdminAvatarMonitoringData,
  AdminPerformanceStats,
  BannerPresetItem,
  ProfileBackgroundId,
  ProfileSystemSettings,
  ProfileThemeId,
} from '../types/krypton.ts';
import { resolveAvatarSrc, UserAvatar } from './UserAvatar.tsx';

interface AdminMediaMonitorPanelProps {
  authToken?: string | null;
  onNotify?: (type: 'success' | 'error', message: string) => void;
}

export const AdminMediaMonitorPanel: React.FC<AdminMediaMonitorPanelProps> = ({
  authToken,
  onNotify,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [banners, setBanners] = useState<BannerPresetItem[]>([]);
  const [newBannerName, setNewBannerName] = useState('');
  const [newBannerCategory, setNewBannerCategory] = useState<'krypton' | 'freefire' | 'pubg' | 'anime'>('krypton');
  const [newBannerUrl, setNewBannerUrl] = useState('');

  const [profileSettings, setProfileSettings] = useState<ProfileSystemSettings>({
    defaultBio: '',
    defaultTheme: 'cyber_cyan',
    defaultBackground: 'obsidian_grid',
    defaultAvatarUrl: '/assets/aistudio/Game_Streamer_9920a294.jpeg',
    defaultBannerUrl: '/assets/banners/krypton_ember_grid.jpg',
    allowCustomAvatarUpload: true,
    allowCustomBannerUpload: true,
    allowUsernameChange: true,
    maxAvatarSizeMb: 3,
    maxBannerSizeMb: 4,
  });

  const [monitoring, setMonitoring] = useState<AdminAvatarMonitoringData | null>(null);
  const [perf, setPerf] = useState<AdminPerformanceStats | null>(null);
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const hdrs = getAuthHeaders(authToken);
    try {
      const [bannersRes, settingsRes, monRes, perfRes] = await Promise.all([
        fetch(apiUrl('/api/admin/cms/banners'), { cache: 'no-store', credentials: 'include', headers: hdrs }).then((r) =>
          readJsonSafe<{ banners?: BannerPresetItem[] }>(r)
        ),
        fetch(apiUrl('/api/admin/profile-settings'), { cache: 'no-store', credentials: 'include', headers: hdrs }).then((r) =>
          readJsonSafe<{ settings?: ProfileSystemSettings }>(r)
        ),
        fetch(apiUrl('/api/admin/avatars/monitoring'), { cache: 'no-store', credentials: 'include', headers: hdrs }).then((r) =>
          readJsonSafe<AdminAvatarMonitoringData>(r)
        ),
        fetch(apiUrl('/api/admin/performance'), { cache: 'no-store', credentials: 'include', headers: hdrs }).then((r) =>
          readJsonSafe<AdminPerformanceStats>(r)
        ),
      ]);
      if (bannersRes.ok && Array.isArray(bannersRes.data?.banners)) {
        setBanners(bannersRes.data!.banners!);
      }
      if (settingsRes.ok && settingsRes.data?.settings) {
        setProfileSettings(settingsRes.data.settings);
      }
      if (monRes.ok && monRes.data) {
        setMonitoring(monRes.data);
      }
      if (perfRes.ok && perfRes.data) {
        setPerf(perfRes.data);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveBanners = async () => {
    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/admin/cms/banners'), {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ banners }),
      });
      const parsed = await readJsonSafe<{ banners?: BannerPresetItem[]; error?: string }>(res);
      if (!parsed.ok) {
        onNotify?.('error', parsed.error || 'Failed to save banners.');
        return;
      }
      if (parsed.data?.banners) setBanners(parsed.data.banners);
      onNotify?.('success', 'تم حفظ مكتبة الأغلفة بنجاح.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfileSettings = async () => {
    setSaving(true);
    try {
      const res = await fetch(apiUrl('/api/admin/profile-settings'), {
        method: 'PUT',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ settings: profileSettings }),
      });
      const parsed = await readJsonSafe<{ settings?: ProfileSystemSettings; error?: string }>(res);
      if (!parsed.ok) {
        onNotify?.('error', parsed.error || 'Failed to save profile defaults.');
        return;
      }
      if (parsed.data?.settings) setProfileSettings(parsed.data.settings);
      onNotify?.('success', 'تم حفظ إعدادات الملف الشخصي الافتراضية.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetUserAvatar = async (userId: string) => {
    setResettingUserId(userId);
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${encodeURIComponent(userId)}/avatar`), {
        method: 'DELETE',
        cache: 'no-store',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      if (res.ok) {
        onNotify?.('success', 'تمت إعادة صورة المستخدم إلى الصورة الافتراضية.');
        void loadAll();
      } else {
        onNotify?.('error', 'تعذّر إعادة تعيين صورة المستخدم.');
      }
    } finally {
      setResettingUserId(null);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatUptime = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m ${sec % 60}s`;
  };

  if (loading && !monitoring && !perf) {
    return (
      <div className="pt-6 border-t border-white/10 space-y-3 animate-pulse">
        <div className="h-24 rounded-xl bg-[#0E1326]" />
        <div className="h-32 rounded-xl bg-[#0E1326]" />
      </div>
    );
  }

  return (
    <div className="pt-6 border-t border-white/10 space-y-6 text-xs">
      {/* Header + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#00E5FF]" />
            <span>Profile Defaults, Banner Library, Upload Monitor & Performance</span>
          </h3>
          <p className="text-[11px] text-[#94A3B8] mt-0.5">
            إدارة الأغلفة، الإعدادات الافتراضية للملف الشخصي، مراقبة أخطاء رفع الصور، وإحصائيات أداء الخادم.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#0E1326] px-3 py-1.5 text-xs text-[#CBD5E1] hover:text-white cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Performance Stats */}
      {perf && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Server Uptime</span>
              <Cpu className="h-3.5 w-3.5 text-[#00E5FF]" />
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {formatUptime(perf.uptimeSeconds)}
            </div>
            <div className="text-[10px] text-[#64748B]">{perf.nodeVersion}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Memory (RSS / Heap)</span>
              <Activity className="h-3.5 w-3.5 text-[#A855F7]" />
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {perf.memoryRssMb} MB
            </div>
            <div className="text-[10px] text-[#64748B]">
              Heap: {perf.memoryHeapUsedMb} / {perf.memoryHeapTotalMb} MB
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Optimized Assets</span>
              <HardDrive className="h-3.5 w-3.5 text-[#00FF87]" />
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {perf.totalAssetsMb} MB
            </div>
            <div className="text-[10px] text-[#64748B]">Mode: {perf.storageMode}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>Active Media Library</span>
              <ImageIcon className="h-3.5 w-3.5 text-[#FBBF24]" />
            </div>
            <div className="mt-1 font-mono-tabular text-lg font-bold text-[#F8FAFC]">
              {perf.activeAvatarPresets} / {perf.activeBannerPresets}
            </div>
            <div className="text-[10px] text-[#64748B]">Avatars / Banners</div>
          </div>
        </div>
      )}

      {/* Banner Library CMS */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-sm font-bold text-[#F8FAFC]">
            Profile Banner Library ({banners.length})
          </h4>
          <button
            type="button"
            disabled={saving || banners.length === 0}
            onClick={() => void handleSaveBanners()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#00E5FF] px-4 py-1.5 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save Banners</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {banners.map((b, idx) => (
            <div
              key={b.id}
              className="rounded-xl border border-white/10 bg-[#080B16]/70 overflow-hidden flex flex-col"
            >
              <img
                src={resolveAvatarSrc(b.url) || '/assets/banners/krypton_ember_grid.jpg'}
                alt={b.name}
                loading="lazy"
                decoding="async"
                draggable={false}
                data-protect-media="true"
                className="w-full h-20 object-cover"
              />
              <div className="p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-[#F8FAFC] truncate">{b.name}</div>
                  <div className="text-[10px] text-[#94A3B8]">{b.category}</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setBanners((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, active: !item.active } : item))
                      )
                    }
                    className={`rounded border px-2 py-0.5 text-[10px] cursor-pointer ${
                      b.active ? 'border-[#00E5FF]/40 text-[#00E5FF]' : 'border-white/10 text-[#94A3B8]'
                    }`}
                  >
                    {b.active ? 'Active' : 'Hidden'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBanners((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded border border-red-400/35 p-1 text-red-300 cursor-pointer"
                    aria-label="Remove banner"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <input
            value={newBannerName}
            onChange={(e) => setNewBannerName(e.target.value)}
            placeholder="Banner Name"
            className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
          />
          <select
            value={newBannerCategory}
            onChange={(e) => setNewBannerCategory(e.target.value as 'krypton' | 'freefire' | 'pubg' | 'anime')}
            className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
          >
            <option value="krypton">KRYPTON FF (Black &amp; Orange)</option>
            <option value="freefire">Free Fire</option>
            <option value="pubg">PUBG Mobile</option>
            <option value="anime">Anime</option>
          </select>
          <input
            value={newBannerUrl}
            onChange={(e) => setNewBannerUrl(e.target.value)}
            placeholder="/assets/banners/..."
            className="rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
          />
          <button
            type="button"
            onClick={() => {
              if (!newBannerName.trim() || !newBannerUrl.trim()) return;
              const badge =
                newBannerCategory === 'krypton'
                  ? 'KRYPTON FF'
                  : newBannerCategory === 'freefire'
                  ? 'Free Fire'
                  : newBannerCategory === 'pubg'
                  ? 'PUBG Mobile'
                  : 'Anime';
              setBanners((prev) => [
                ...prev,
                {
                  id: `banner-${Date.now()}`,
                  name: newBannerName.trim(),
                  category: newBannerCategory,
                  badge,
                  url: newBannerUrl.trim(),
                  active: true,
                },
              ]);
              setNewBannerName('');
              setNewBannerUrl('');
            }}
            className="min-h-[38px] rounded-lg border border-white/25 text-white font-semibold cursor-pointer"
          >
            + Add Banner
          </button>
        </div>
      </div>

      {/* Default Profile Settings */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#00FF87]" />
            <span>Profile Defaults & Upload Rules</span>
          </h4>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveProfileSettings()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#00FF87] px-4 py-1.5 text-xs font-bold text-[#080B16] disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            <span>Save Rules</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Default Avatar URL</span>
            <input
              value={profileSettings.defaultAvatarUrl}
              onChange={(e) => setProfileSettings((p) => ({ ...p, defaultAvatarUrl: e.target.value }))}
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Default Banner URL</span>
            <input
              value={profileSettings.defaultBannerUrl}
              onChange={(e) => setProfileSettings((p) => ({ ...p, defaultBannerUrl: e.target.value }))}
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Default Theme</span>
            <select
              value={profileSettings.defaultTheme}
              onChange={(e) =>
                setProfileSettings((p) => ({ ...p, defaultTheme: e.target.value as ProfileThemeId }))
              }
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            >
              <option value="cyber_cyan">Cyber Cyan</option>
              <option value="neon_purple">Neon Purple</option>
              <option value="emerald_core">Emerald Core</option>
              <option value="solar_gold">Solar Gold</option>
              <option value="crimson_edge">Crimson Edge</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Default Background</span>
            <select
              value={profileSettings.defaultBackground}
              onChange={(e) =>
                setProfileSettings((p) => ({
                  ...p,
                  defaultBackground: e.target.value as ProfileBackgroundId,
                }))
              }
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            >
              <option value="obsidian_grid">Obsidian Grid</option>
              <option value="cyber_aurora">Cyber Aurora</option>
              <option value="emerald_matrix">Emerald Matrix</option>
              <option value="midnight_nebula">Midnight Nebula</option>
              <option value="carbon_stealth">Carbon Stealth</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Max Avatar Size (MB)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={profileSettings.maxAvatarSizeMb}
              onChange={(e) =>
                setProfileSettings((p) => ({
                  ...p,
                  maxAvatarSizeMb: Math.min(5, Math.max(1, Number(e.target.value) || 3)),
                }))
              }
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-[#94A3B8]">Max Banner Size (MB)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={profileSettings.maxBannerSizeMb}
              onChange={(e) =>
                setProfileSettings((p) => ({
                  ...p,
                  maxBannerSizeMb: Math.min(5, Math.max(1, Number(e.target.value) || 4)),
                }))
              }
              className="w-full rounded-lg border border-white/10 bg-[#080B16] px-3 py-2 min-h-[38px]"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          {(
            [
              { key: 'allowCustomAvatarUpload', label: 'Allow Avatar Upload' },
              { key: 'allowCustomBannerUpload', label: 'Allow Banner Upload' },
              { key: 'allowUsernameChange', label: 'Allow Username Change' },
            ] as const
          ).map((toggle) => (
            <button
              key={toggle.key}
              type="button"
              onClick={() =>
                setProfileSettings((p) => ({ ...p, [toggle.key]: !p[toggle.key] }))
              }
              className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                profileSettings[toggle.key]
                  ? 'border-[#00FF87]/40 bg-[#00FF87]/10 text-[#00FF87]'
                  : 'border-white/10 bg-[#080B16] text-[#94A3B8]'
              }`}
            >
              {profileSettings[toggle.key] ? 'ON' : 'OFF'} · {toggle.label}
            </button>
          ))}
        </div>
      </div>

      {/* Upload Monitoring & Stored User Avatars */}
      {monitoring && (
        <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#FBBF24]" />
              <span>Avatar & Banner Upload Monitor</span>
            </h4>
            <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
              Local Disk: {monitoring.stats.localStoredFiles} files ({formatBytes(monitoring.stats.localStorageBytes)})
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#080B16]/70 p-3">
              <div className="text-[10px] text-[#94A3B8]">Total Attempts</div>
              <div className="font-mono-tabular text-lg font-bold text-white">{monitoring.stats.totalUploads}</div>
            </div>
            <div className="rounded-xl border border-[#00FF87]/25 bg-[#00FF87]/5 p-3">
              <div className="text-[10px] text-[#00FF87]">Success</div>
              <div className="font-mono-tabular text-lg font-bold text-[#00FF87]">{monitoring.stats.successCount}</div>
            </div>
            <div className="rounded-xl border border-red-400/25 bg-red-500/5 p-3">
              <div className="text-[10px] text-red-300">Errors</div>
              <div className="font-mono-tabular text-lg font-bold text-red-300">{monitoring.stats.errorCount}</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#080B16]/70 p-3">
              <div className="text-[10px] text-[#94A3B8]">Custom Users</div>
              <div className="font-mono-tabular text-lg font-bold text-[#00E5FF]">
                {monitoring.stats.usersWithCustomAvatar} / {monitoring.stats.usersWithCustomBanner}
              </div>
            </div>
          </div>

          {/* Recent Logs */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold text-[#CBD5E1]">Recent Upload Events</div>
            {monitoring.recentLogs.length === 0 ? (
              <p className="text-[11px] text-[#64748B] py-2">No upload events recorded yet.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {monitoring.recentLogs.slice(0, 15).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-white/10 bg-[#080B16]/70 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {log.status === 'success' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#00FF87] shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                      )}
                      <span className="font-bold text-[#F8FAFC] uppercase">{log.kind}</span>
                      <span className="text-[#94A3B8] truncate">{log.userEmail}</span>
                      {log.reason && <span className="text-red-300 truncate">— {log.reason}</span>}
                    </div>
                    <span className="text-[10px] text-[#64748B] font-mono-tabular" dir="ltr">
                      {log.sizeBytes ? formatBytes(log.sizeBytes) : ''} · {formatAlgiersDateTime(log.createdAt, { includeTz: true })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Stored User Avatars */}
          {monitoring.userAvatars.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-bold text-[#CBD5E1]">
                Stored User Avatars ({monitoring.userAvatars.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-60 overflow-y-auto">
                {monitoring.userAvatars.map((u) => (
                  <div
                    key={u.userId}
                    className="rounded-xl border border-white/10 bg-[#080B16]/70 p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={u.avatarUrl} name={u.username} size="sm" shape="rounded" />
                      <div className="min-w-0">
                        <div className="font-bold text-[#F8FAFC] truncate">{u.username}</div>
                        <div className="text-[10px] text-[#94A3B8] truncate">{u.email}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={resettingUserId === u.userId}
                      onClick={() => void handleResetUserAvatar(u.userId)}
                      title="Reset to default avatar"
                      className="rounded-lg border border-white/10 p-1.5 text-[#CBD5E1] hover:text-white hover:border-red-400/40 cursor-pointer"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${resettingUserId === u.userId ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
