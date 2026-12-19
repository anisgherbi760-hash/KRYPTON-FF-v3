import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  Sliders,
  ToggleLeft,
  ToggleRight,
  X,
} from 'lucide-react';
import type {
  FeatureFlagCategory,
  FeatureFlagConfig,
  FeatureFlagsMap,
} from '../types/krypton';
import { FeatureUnavailableModal } from './FeatureUnavailableModal';

interface AdminFeatureManagerPanelProps {
  authToken?: string | null;
  onChanged?: (flags: FeatureFlagsMap) => void;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
}

const CATEGORY_META: Record<FeatureFlagCategory | 'all', { label: string }> = {
  all: { label: 'الكل' },
  interface: { label: 'الواجهات' },
  checker: { label: 'الفحص' },
  service: { label: 'الخدمات' },
  community: { label: 'المجتمع والدعم' },
};

const ORDERED_IDS = [
  'freefire_ui',
  'pubg_ui',
  'freefire_checker',
  'pubg_checker',
  'freefire_likes',
  'dna_card',
  'gallery',
  'referrals',
  'ai_assistant',
  'complaints',
];

const DEFAULT_TITLE = 'غير متوفر حالياً';
const DEFAULT_MESSAGE = 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.';

export const AdminFeatureManagerPanel: React.FC<AdminFeatureManagerPanelProps> = ({
  authToken,
  onChanged,
  onNotice,
  onError,
}) => {
  const [flags, setFlags] = useState<FeatureFlagsMap>({});
  const [drafts, setDrafts] = useState<FeatureFlagsMap>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<FeatureFlagCategory | 'all'>('all');
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewFeature, setPreviewFeature] = useState<FeatureFlagConfig | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState<FeatureFlagCategory>('service');
  const [newAlertTitle, setNewAlertTitle] = useState(DEFAULT_TITLE);
  const [newAlertMessage, setNewAlertMessage] = useState(DEFAULT_MESSAGE);
  const [creating, setCreating] = useState(false);

  const getHeaders = useCallback((): HeadersInit => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    return headers;
  }, [authToken]);

  const showSuccess = useCallback(
    (msg: string) => {
      setLocalError(null);
      setLocalNotice(msg);
      onNotice?.(msg);
      window.setTimeout(() => {
        setLocalNotice((prev) => (prev === msg ? null : prev));
      }, 3500);
    },
    [onNotice]
  );

  const showFailure = useCallback(
    (msg: string) => {
      setLocalNotice(null);
      setLocalError(msg);
      onError?.(msg);
    },
    [onError]
  );

  const fetchFlags = useCallback(async () => {
    setLoading(true);
    setLocalError(null);
    try {
      const res = await fetch('/api/admin/features', {
        headers: getHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذّر تحميل إعدادات الخدمات والميزات.');
      }
      const next = (data.featureFlags || {}) as FeatureFlagsMap;
      setFlags(next);
      setDrafts(next);
    } catch (err) {
      showFailure(err instanceof Error ? err.message : 'تعذّر تحميل إعدادات الخدمات.');
    } finally {
      setLoading(false);
    }
  }, [getHeaders, showFailure]);

  useEffect(() => {
    void fetchFlags();
  }, [fetchFlags]);

  const orderedList = useMemo(() => {
    const values = Object.values(drafts);
    const filtered =
      activeCategory === 'all'
        ? values
        : values.filter((item) => item.category === activeCategory);
    return filtered.sort((a, b) => {
      const ia = ORDERED_IDS.indexOf(a.id);
      const ib = ORDERED_IDS.indexOf(b.id);
      if (ia === -1 && ib === -1) return a.label.localeCompare(b.label, 'ar');
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }, [drafts, activeCategory]);

  const counts = useMemo(() => {
    const list = Object.values(flags);
    const active = list.filter((f) => f.enabled).length;
    return { total: list.length, active, disabled: list.length - active };
  }, [flags]);

  const updateDraftField = (
    id: string,
    field: keyof Pick<FeatureFlagConfig, 'label' | 'description' | 'alertTitle' | 'alertMessage' | 'category'>,
    value: string
  ) => {
    setDrafts((prev) => {
      const current = prev[id];
      if (!current) return prev;
      return {
        ...prev,
        [id]: { ...current, [field]: value },
      };
    });
  };

  const isDirty = (id: string) => {
    const a = flags[id];
    const b = drafts[id];
    if (!a || !b) return false;
    return (
      a.label !== b.label ||
      a.description !== b.description ||
      a.alertTitle !== b.alertTitle ||
      a.alertMessage !== b.alertMessage ||
      a.category !== b.category
    );
  };

  const handleToggle = async (feature: FeatureFlagConfig) => {
    const nextEnabled = !feature.enabled;
    setTogglingId(feature.id);
    setLocalError(null);
    try {
      const res = await fetch(`/api/admin/features/${encodeURIComponent(feature.id)}`, {
        method: 'PUT',
        headers: getHeaders(),
        credentials: 'include',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذّر تغيير حالة الميزة.');
      }
      const updatedMap = (data.featureFlags || {}) as FeatureFlagsMap;
      setFlags(updatedMap);
      setDrafts((prev) => ({
        ...prev,
        [feature.id]: {
          ...(prev[feature.id] || updatedMap[feature.id]),
          enabled: nextEnabled,
          updatedAt: updatedMap[feature.id]?.updatedAt || new Date().toISOString(),
          updatedBy: updatedMap[feature.id]?.updatedBy ?? null,
        },
      }));
      onChanged?.(updatedMap);
      showSuccess(
        nextEnabled
          ? `تم تشغيل "${feature.label}" بنجاح ومزامنتها لجميع المستخدمين.`
          : `تم تعطيل "${feature.label}" وإظهار رسالة عدم التوفر للمستخدمين.`
      );
    } catch (err) {
      showFailure(err instanceof Error ? err.message : 'حدث خطأ أثناء تحديث الحالة.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveDetails = async (id: string) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    setLocalError(null);
    try {
      const res = await fetch(`/api/admin/features/${encodeURIComponent(id)}`, {
        method: 'PUT',
        headers: getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          label: draft.label.trim() || id,
          description: draft.description.trim() || 'ميزة في المنصة.',
          category: draft.category,
          alertTitle: draft.alertTitle.trim() || DEFAULT_TITLE,
          alertMessage: draft.alertMessage.trim() || DEFAULT_MESSAGE,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذّر حفظ التعديلات.');
      }
      const updatedMap = (data.featureFlags || {}) as FeatureFlagsMap;
      setFlags(updatedMap);
      setDrafts(updatedMap);
      onChanged?.(updatedMap);
      showSuccess(`تم حفظ إعدادات "${draft.label}" في قاعدة البيانات بنجاح.`);
    } catch (err) {
      showFailure(err instanceof Error ? err.message : 'تعذّر حفظ التعديلات.');
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateCustomFeature = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeId = newId.trim().toLowerCase().replace(/\s+/g, '_');
    if (!/^[a-z0-9_-]{2,48}$/.test(safeId)) {
      showFailure('معرّف الميزة يجب أن يحتوي على أحرف إنجليزية صغيرة أو أرقام أو _ أو - فقط.');
      return;
    }
    if (!newLabel.trim()) {
      showFailure('يرجى إدخال اسم الميزة.');
      return;
    }
    setCreating(true);
    setLocalError(null);
    try {
      const res = await fetch(`/api/admin/features/${encodeURIComponent(safeId)}`, {
        method: 'PUT',
        headers: getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          enabled: true,
          label: newLabel.trim(),
          description: newDescription.trim() || 'ميزة مخصصة في المنصة.',
          category: newCategory,
          alertTitle: newAlertTitle.trim() || DEFAULT_TITLE,
          alertMessage: newAlertMessage.trim() || DEFAULT_MESSAGE,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'تعذّر إضافة الميزة الجديدة.');
      }
      const updatedMap = (data.featureFlags || {}) as FeatureFlagsMap;
      setFlags(updatedMap);
      setDrafts(updatedMap);
      onChanged?.(updatedMap);
      setNewId('');
      setNewLabel('');
      setNewDescription('');
      setNewCategory('service');
      setNewAlertTitle(DEFAULT_TITLE);
      setNewAlertMessage(DEFAULT_MESSAGE);
      setShowAddForm(false);
      showSuccess(`تمت إضافة الميزة "${newLabel.trim()}" وحفظها بنجاح.`);
    } catch (err) {
      showFailure(err instanceof Error ? err.message : 'تعذّر إضافة الميزة الجديدة.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Summary */}
      <div className="rounded-3xl border border-slate-800 bg-[#0b101b]/90 p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                <Sliders className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white">إدارة الخدمات والميزات</h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  التحكم الكامل في تشغيل وتعطيل واجهات وخدمات KRYPTON FF مع حفظ فوري في قاعدة البيانات ومزامنة لجميع المستخدمين.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              <span>متاحة: {counts.active}</span>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-400 shadow-[0_0_8px_#f87171]" />
              <span>معطلة: {counts.disabled}</span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
            >
              {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showAddForm ? 'إلغاء' : 'إضافة ميزة جديدة'}</span>
            </button>
            <button
              type="button"
              onClick={() => void fetchFlags()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:border-slate-500 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2">
          {(Object.keys(CATEGORY_META) as Array<FeatureFlagCategory | 'all'>).map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  active
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                }`}
              >
                {CATEGORY_META[cat].label}
              </button>
            );
          })}
        </div>

        {localNotice && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{localNotice}</span>
          </div>
        )}
        {localError && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-3 text-xs sm:text-sm font-bold text-red-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-400" />
            <span>{localError}</span>
          </div>
        )}
      </div>

      {/* Add Custom Feature Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustomFeature}
          className="rounded-3xl border border-cyan-500/30 bg-[#0b1320]/95 p-5 sm:p-6 shadow-xl space-y-4"
        >
          <h3 className="text-base font-black text-white">إضافة ميزة أو خدمة جديدة</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">
                المعرّف التقني (ID)
              </label>
              <input
                type="text"
                dir="ltr"
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="example_service"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">اسم الميزة</label>
              <input
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="مثال: متجر الشحن"
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">التصنيف</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as FeatureFlagCategory)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              >
                <option value="interface">الواجهات</option>
                <option value="checker">الفحص</option>
                <option value="service">الخدمات</option>
                <option value="community">المجتمع والدعم</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-300">وصف الخدمة</label>
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="وصف مختصر يوضح وظيفة الميزة."
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">
                عنوان نافذة التنبيه
              </label>
              <input
                type="text"
                value={newAlertTitle}
                onChange={(e) => setNewAlertTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">
                رسالة عدم التوفر
              </label>
              <input
                type="text"
                value={newAlertMessage}
                onChange={(e) => setNewAlertMessage(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-5 py-2 text-xs font-black text-white transition hover:bg-cyan-500 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? 'جاري الإضافة...' : 'إضافة وحفظ الميزة'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Feature Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-3xl border border-slate-800 bg-[#0b101b]/70"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {orderedList.map((feature) => {
            const enabled = feature.enabled;
            const dirty = isDirty(feature.id);
            const busyToggle = togglingId === feature.id;
            const busySave = savingId === feature.id;

            return (
              <div
                key={feature.id}
                className={`flex flex-col rounded-3xl border p-5 sm:p-6 transition-all shadow-lg ${
                  enabled
                    ? 'border-emerald-500/30 bg-gradient-to-b from-[#0b1416] to-[#0a0f18]'
                    : 'border-red-500/40 bg-gradient-to-b from-[#170b0f] to-[#0d0a10]'
                }`}
              >
                {/* Top Row: Title, Status, Toggle */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white truncate">
                        {feature.label}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-black ${
                          enabled
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-red-500/40 bg-red-500/15 text-red-300'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            enabled ? 'bg-emerald-400' : 'bg-red-400'
                          }`}
                        />
                        {enabled ? 'متاحة' : 'معطلة'}
                      </span>
                      <span className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                        {CATEGORY_META[feature.category]?.label || feature.category}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500" dir="ltr">
                      {feature.id}
                    </p>
                  </div>

                  {/* Toggle Switch */}
                  <button
                    type="button"
                    disabled={busyToggle}
                    onClick={() => void handleToggle(feature)}
                    aria-pressed={enabled}
                    aria-label={enabled ? `تعطيل ${feature.label}` : `تشغيل ${feature.label}`}
                    className={`inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-black transition cursor-pointer disabled:opacity-60 ${
                      enabled
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'border-red-400/50 bg-red-500/20 text-red-200 hover:bg-red-500/30'
                    }`}
                  >
                    {enabled ? (
                      <ToggleRight className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <ToggleLeft className="h-5 w-5 text-red-400" />
                    )}
                    <span>{busyToggle ? 'جاري التحديث...' : enabled ? 'مفعّلة' : 'موقوفة'}</span>
                  </button>
                </div>

                {/* Editable Fields */}
                <div className="mt-4 space-y-3.5 flex-1">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      وصف الخدمة
                    </label>
                    <input
                      type="text"
                      value={feature.description}
                      onChange={(e) => updateDraftField(feature.id, 'description', e.target.value)}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-emerald-400"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      عنوان نافذة التنبيه عند التعطيل
                    </label>
                    <input
                      type="text"
                      value={feature.alertTitle}
                      onChange={(e) => updateDraftField(feature.id, 'alertTitle', e.target.value)}
                      placeholder={DEFAULT_TITLE}
                      className="w-full rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-red-400"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-300">
                      رسالة عدم التوفر
                    </label>
                    <textarea
                      rows={2}
                      value={feature.alertMessage}
                      onChange={(e) =>
                        updateDraftField(feature.id, 'alertMessage', e.target.value)
                      }
                      placeholder={DEFAULT_MESSAGE}
                      className="w-full resize-none rounded-xl border border-slate-700/80 bg-slate-950/70 px-3.5 py-2 text-xs sm:text-sm text-white outline-none transition focus:border-red-400"
                    />
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4">
                  <button
                    type="button"
                    onClick={() => setPreviewFeature(feature)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/20 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>معاينة النافذة</span>
                  </button>

                  <button
                    type="button"
                    disabled={busySave || !dirty}
                    onClick={() => void handleSaveDetails(feature.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
                      dirty
                        ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-900/40 hover:bg-emerald-500'
                        : 'border border-slate-800 bg-slate-900/60 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{busySave ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
                  </button>
                </div>

                {feature.updatedBy && (
                  <p className="mt-2 text-[10px] text-slate-500">
                    آخر تعديل بواسطة: {feature.updatedBy}
                    {feature.updatedAt
                      ? ` • ${new Date(feature.updatedAt).toLocaleString('ar-EG')}`
                      : ''}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      <FeatureUnavailableModal
        open={Boolean(previewFeature)}
        title={previewFeature?.alertTitle || DEFAULT_TITLE}
        message={previewFeature?.alertMessage || DEFAULT_MESSAGE}
        featureLabel={previewFeature?.label}
        onClose={() => setPreviewFeature(null)}
      />
    </div>
  );
};
