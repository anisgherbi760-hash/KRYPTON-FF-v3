import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FlaskConical,
  History,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  X,
} from 'lucide-react';
import type {
  AdminAuditLog,
  FeatureFlagCategory,
  FeatureFlagConfig,
  FeatureFlagsMap,
  FeatureFlagStatus,
} from '../types/krypton';
import { FeatureUnavailableModal } from './FeatureUnavailableModal';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';

interface AdminFeatureManagerPanelProps {
  authToken?: string | null;
  mode?: 'all' | 'disabled_only';
  onChanged?: (flags: FeatureFlagsMap) => void;
  onNotice?: (msg: string) => void;
  onError?: (msg: string) => void;
  onNavigateSection?: (section: 'uid_checker' | 'complaints' | 'ai' | 'dna' | 'gallery') => void;
}

const CATEGORY_META: Record<FeatureFlagCategory | 'all' | 'disabled_only', { label: string }> = {
  all: { label: 'الكل' },
  disabled_only: { label: 'الميزات المعطّلة والتجريبية' },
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
  'ai_assistant',
  'complaints',
];

const FEATURE_ADMIN_ROUTE_MAP: Record<
  string,
  {
    routePath: string;
    apiEndpoints: string[];
    adminShortcut?: {
      section: 'uid_checker' | 'complaints' | 'ai' | 'dna' | 'gallery';
      label: string;
    };
  }
> = {
  freefire_ui: {
    routePath: '/',
    apiEndpoints: ['/api/freefire/check-account', '/api/likes/send'],
    adminShortcut: { section: 'uid_checker', label: 'معاينة فاحص Free Fire في الإدارة' },
  },
  pubg_ui: {
    routePath: '/pubg',
    apiEndpoints: ['/api/pubg/check-account'],
  },
  freefire_checker: {
    routePath: '/ (UID Checker)',
    apiEndpoints: ['/api/freefire/check-account', '/api/info'],
    adminShortcut: { section: 'uid_checker', label: 'تشغيل فحص تجريبي من لوحة الإدارة' },
  },
  pubg_checker: {
    routePath: '/pubg',
    apiEndpoints: ['/api/pubg/check-account'],
  },
  freefire_likes: {
    routePath: '/likes',
    apiEndpoints: ['/api/likes/send', '/api/freefire/likes', '/api/likes/status'],
  },
  dna_card: {
    routePath: '/ (DNA Modal)',
    apiEndpoints: ['/api/dna/claim', '/api/dna/cards'],
    adminShortcut: { section: 'dna', label: 'عرض سجلات بطاقات DNA' },
  },
  gallery: {
    routePath: '/ (Gallery)',
    apiEndpoints: ['/api/content/public'],
    adminShortcut: { section: 'gallery', label: 'إدارة المعرض والوسائط' },
  },
  ai_assistant: {
    routePath: 'Floating AI Assistant',
    apiEndpoints: ['/api/ai/chat'],
    adminShortcut: { section: 'ai', label: 'إدارة ومراقبة الذكاء الاصطناعي' },
  },
  complaints: {
    routePath: '/complaints',
    apiEndpoints: ['/api/complaints', '/api/complaints/my'],
    adminShortcut: { section: 'complaints', label: 'فتح مركز الشكاوى في الإدارة' },
  },
};

const STATUS_META: Record<
  FeatureFlagStatus,
  { label: string; badgeClass: string; dotClass: string; description: string }
> = {
  active: {
    label: 'متاحة للجميع',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    dotClass: 'bg-emerald-400',
    description: 'ظاهرة ومفعّلة لجميع الزوار والمستخدمين.',
  },
  testing: {
    label: 'تحت التجربة (إدارة فقط)',
    badgeClass: 'border-amber-500/45 bg-amber-500/15 text-amber-300',
    dotClass: 'bg-amber-400',
    description: 'مخفية تماماً عن المستخدمين العاديين ومغلقة برمز 503؛ متاحة للإدارة فقط.',
  },
  disabled: {
    label: 'معطّلة (مخفية)',
    badgeClass: 'border-red-500/40 bg-red-500/15 text-red-300',
    dotClass: 'bg-red-400',
    description: 'مخفية عن القوائم والواجهات والأزرار للمستخدمين ومغلقة على الخادم (503).',
  },
};

const DEFAULT_TITLE = 'غير متوفر حالياً';
const DEFAULT_MESSAGE = 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.';

function getEffectiveStatus(feature: FeatureFlagConfig): FeatureFlagStatus {
  if (feature.status === 'active' || feature.status === 'disabled' || feature.status === 'testing') {
    return feature.status;
  }
  return feature.enabled ? 'active' : 'disabled';
}

export const AdminFeatureManagerPanel: React.FC<AdminFeatureManagerPanelProps> = ({
  authToken,
  mode = 'all',
  onChanged,
  onNotice,
  onError,
  onNavigateSection,
}) => {
  const [flags, setFlags] = useState<FeatureFlagsMap>({});
  const [drafts, setDrafts] = useState<FeatureFlagsMap>({});
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<
    FeatureFlagCategory | 'all' | 'disabled_only'
  >(mode === 'disabled_only' ? 'disabled_only' : 'all');
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewFeature, setPreviewFeature] = useState<FeatureFlagConfig | null>(null);
  const [inspectFeature, setInspectFeature] = useState<FeatureFlagConfig | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newId, setNewId] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState<FeatureFlagCategory>('service');
  const [newStatus, setNewStatus] = useState<FeatureFlagStatus>('testing');
  const [newAlertTitle, setNewAlertTitle] = useState(DEFAULT_TITLE);
  const [newAlertMessage, setNewAlertMessage] = useState(DEFAULT_MESSAGE);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setActiveCategory(mode === 'disabled_only' ? 'disabled_only' : 'all');
  }, [mode]);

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
      if (Array.isArray(data.auditLogs)) {
        setAuditLogs(data.auditLogs as AdminAuditLog[]);
      }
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
        : activeCategory === 'disabled_only'
        ? values.filter((item) => getEffectiveStatus(item) !== 'active')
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
    let active = 0;
    let testing = 0;
    let disabled = 0;
    for (const item of list) {
      const st = getEffectiveStatus(item);
      if (st === 'active') active++;
      else if (st === 'testing') testing++;
      else disabled++;
    }
    return { total: list.length, active, testing, disabled };
  }, [flags]);

  const updateDraftField = (
    id: string,
    field: keyof Pick<
      FeatureFlagConfig,
      'label' | 'description' | 'alertTitle' | 'alertMessage' | 'category'
    >,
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

  const handleStatusChange = async (
    feature: FeatureFlagConfig,
    nextStatus: FeatureFlagStatus
  ) => {
    if (getEffectiveStatus(feature) === nextStatus) return;
    setTogglingId(feature.id);
    setLocalError(null);
    try {
      const res = await fetch(`/api/admin/features/${encodeURIComponent(feature.id)}`, {
        method: 'PUT',
        headers: getHeaders(),
        credentials: 'include',
        body: JSON.stringify({
          status: nextStatus,
          enabled: nextStatus === 'active',
        }),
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
          status: nextStatus,
          enabled: nextStatus === 'active',
          updatedAt: updatedMap[feature.id]?.updatedAt || new Date().toISOString(),
          updatedBy: updatedMap[feature.id]?.updatedBy ?? null,
        },
      }));
      onChanged?.(updatedMap);
      void fetchFlags();
      showSuccess(
        nextStatus === 'active'
          ? `تم تفعيل "${feature.label}" لجميع المستخدمين بنجاح.`
          : nextStatus === 'testing'
          ? `تم تحويل "${feature.label}" إلى وضع التجربة (مخفية عن المستخدمين ومتاحة للإدارة فقط).`
          : `تم تعطيل "${feature.label}" وإخفاؤها عن المستخدمين وإغلاق مساراتها على الخادم.`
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
      void fetchFlags();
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
          status: newStatus,
          enabled: newStatus === 'active',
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
      setNewStatus('testing');
      setNewAlertTitle(DEFAULT_TITLE);
      setNewAlertMessage(DEFAULT_MESSAGE);
      setShowAddForm(false);
      void fetchFlags();
      showSuccess(`تمت إضافة الميزة "${newLabel.trim()}" وحفظها بنجاح.`);
    } catch (err) {
      showFailure(err instanceof Error ? err.message : 'تعذّر إضافة الميزة الجديدة.');
    } finally {
      setCreating(false);
    }
  };

  const isDisabledView = mode === 'disabled_only';

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Summary */}
      <div className="rounded-3xl border border-slate-800 bg-[#0b101b]/90 p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${
                  isDisabledView
                    ? 'border-amber-500/35 bg-amber-500/15 text-amber-400'
                    : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                }`}
              >
                {isDisabledView ? <Lock className="h-5 w-5" /> : <Sliders className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="text-xl font-black text-white">
                  {isDisabledView
                    ? 'الميزات المعطّلة والتجريبية — معاينة الإدارة فقط'
                    : 'إدارة الخدمات والميزات'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  {isDisabledView
                    ? 'الميزات المعطّلة أو الموضوعة تحت التجربة مخفية تماماً عن الزوار والمستخدمين العاديين، ويمكنك فحصها ومعاينتها بأمان هنا دون تفعيلها للعامة.'
                    : 'التحكم الكامل في تشغيل وتعطيل ووضع التجربة لواجهات وخدمات KRYPTON FF مع حفظ فوري وسجل رقابة.'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>متاحة: {counts.active}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span>تجريبية: {counts.testing}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-bold text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-400" />
              <span>معطلة: {counts.disabled}</span>
            </div>
            {!isDisabledView && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
              >
                {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>{showAddForm ? 'إلغاء' : 'إضافة ميزة جديدة'}</span>
              </button>
            )}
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

        {/* Filter Tabs (shown in full manager mode) */}
        {!isDisabledView && (
          <div className="mt-5 flex flex-wrap gap-2">
            {(
              ['all', 'disabled_only', 'interface', 'checker', 'service', 'community'] as const
            ).map((cat) => {
              const active = activeCategory === cat;
              const badgeCount =
                cat === 'disabled_only' ? counts.disabled + counts.testing : undefined;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? cat === 'disabled_only'
                        ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                        : 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                      : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  <span>{CATEGORY_META[cat].label}</span>
                  {typeof badgeCount === 'number' && (
                    <span className="rounded-full bg-black/35 px-1.5 py-0.5 text-[10px]">
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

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
      {showAddForm && !isDisabledView && (
        <form
          onSubmit={handleCreateCustomFeature}
          className="rounded-3xl border border-cyan-500/30 bg-[#0b1320]/95 p-5 sm:p-6 shadow-xl space-y-4"
        >
          <h3 className="text-base font-black text-white">إضافة ميزة أو خدمة جديدة</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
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
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-300">الحالة الابتدائية</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as FeatureFlagStatus)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              >
                <option value="testing">تحت التجربة (إدارة فقط)</option>
                <option value="disabled">معطّلة (مخفية)</option>
                <option value="active">متاحة للجميع</option>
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
      ) : orderedList.length === 0 ? (
        <div className="rounded-3xl border border-emerald-500/30 bg-[#0b1416] p-8 text-center space-y-2">
          <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400" />
          <h3 className="text-base font-black text-white">
            لا توجد ميزات معطّلة أو تجريبية حالياً
          </h3>
          <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
            جميع خدمات المنصة في حالة <strong className="text-emerald-300">متاحة للجميع</strong>. يمكنك وضع أي ميزة في وضع المعطّلة أو تحت التجربة من تبويب إدارة الخدمات والميزات.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {orderedList.map((feature) => {
            const status = getEffectiveStatus(feature);
            const stMeta = STATUS_META[status];
            const dirty = isDirty(feature.id);
            const busyToggle = togglingId === feature.id;
            const busySave = savingId === feature.id;

            return (
              <div
                key={feature.id}
                className={`flex flex-col rounded-3xl border p-5 sm:p-6 transition-all shadow-lg ${
                  status === 'active'
                    ? 'border-emerald-500/30 bg-gradient-to-b from-[#0b1416] to-[#0a0f18]'
                    : status === 'testing'
                    ? 'border-amber-500/40 bg-gradient-to-b from-[#171209] to-[#0d0c10]'
                    : 'border-red-500/40 bg-gradient-to-b from-[#170b0f] to-[#0d0a10]'
                }`}
              >
                {/* Top Row: Title, Status, 3-state Selector */}
                <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-black text-white truncate">
                          {feature.label}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-black ${stMeta.badgeClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${stMeta.dotClass}`} />
                          {stMeta.label}
                        </span>
                        <span className="rounded-lg border border-slate-700/70 bg-slate-900/70 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                          {CATEGORY_META[feature.category]?.label || feature.category}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-500" dir="ltr">
                        {feature.id}
                      </p>
                    </div>
                  </div>

                  {/* 3-State Status Switcher */}
                  <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-1">
                    {(
                      [
                        { id: 'active', label: 'متاحة', Icon: CheckCircle2, activeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50' },
                        { id: 'testing', label: 'تحت التجربة', Icon: FlaskConical, activeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/50' },
                        { id: 'disabled', label: 'معطّلة', Icon: Lock, activeCls: 'bg-red-500/20 text-red-200 border-red-400/50' },
                      ] as const
                    ).map((opt) => {
                      const isSelected = status === opt.id;
                      const Icon = opt.Icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={busyToggle}
                          onClick={() => void handleStatusChange(feature, opt.id)}
                          aria-pressed={isSelected}
                          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-black transition cursor-pointer disabled:opacity-60 ${
                            isSelected
                              ? opt.activeCls
                              : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>{busyToggle && isSelected ? '...' : opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-slate-400">{stMeta.description}</p>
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
                      عنوان نافذة التنبيه / الحظر (API 503)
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
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectFeature(feature)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/20 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>معاينة الإدارة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewFeature(feature)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-200 transition hover:bg-red-500/20 cursor-pointer"
                    >
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>رسالة الحظر</span>
                    </button>
                  </div>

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
                      ? ` • ${formatAlgiersDateTime(feature.updatedAt, { includeTz: true })}`
                      : ''}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Feature Change Audit Log */}
      {auditLogs.length > 0 && (
        <div className="rounded-3xl border border-slate-800 bg-[#0b101b]/90 p-5 sm:p-6 shadow-xl space-y-3">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <History className="h-4 w-4 text-cyan-400" />
            <span>سجل تغييرات حالة الميزات (Audit Log)</span>
          </div>
          <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-xl border border-slate-800/80">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-3 py-2">الميزة</th>
                  <th className="px-3 py-2">التحول</th>
                  <th className="px-3 py-2">المشرف</th>
                  <th className="px-3 py-2">الوقت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {auditLogs.slice(0, 15).map((log) => {
                  const prev = String(log.details?.previousStatus || '—');
                  const next = String(
                    log.details?.newStatus ||
                      (log.details?.enabled === false ? 'disabled' : 'active')
                  );
                  return (
                    <tr key={log.id} className="hover:bg-white/5">
                      <td className="px-3 py-2 font-mono text-cyan-200" dir="ltr">
                        {log.targetId || 'bulk'}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-200" dir="ltr">
                        {prev} → {next}
                      </td>
                      <td className="px-3 py-2 text-slate-300">{log.actorEmail}</td>
                      <td className="px-3 py-2 font-mono text-slate-400" dir="ltr">
                        {formatAlgiersDateTime(log.createdAt, { includeTz: true })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Admin Safe Inspection Sandbox Modal */}
      {inspectFeature && (
        <div
          role="dialog"
          aria-modal="true"
          dir="rtl"
          className="fixed inset-0 z-[940] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl rounded-3xl border border-cyan-500/40 bg-[#0b101b] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                    معاينة إدارة آمنة (Admin Only)
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      STATUS_META[getEffectiveStatus(inspectFeature)].badgeClass
                    }`}
                  >
                    {STATUS_META[getEffectiveStatus(inspectFeature)].label}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-black text-white">
                  {inspectFeature.label} ({inspectFeature.id})
                </h3>
                <p className="text-xs text-slate-400 mt-1">{inspectFeature.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectFeature(null)}
                className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-400 hover:text-white cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-1.5">
                <div className="text-slate-400 font-bold">الظهور للزوار والمستخدمين</div>
                <div className="font-bold text-white">
                  {getEffectiveStatus(inspectFeature) === 'active'
                    ? 'ظاهرة في القوائم والواجهات'
                    : 'مخفية تماماً عن القوائم والأزرار والواجهات'}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-1.5">
                <div className="text-slate-400 font-bold">حماية الخادم (Non-Admin API)</div>
                <div className="font-mono text-amber-300" dir="ltr">
                  {getEffectiveStatus(inspectFeature) === 'active'
                    ? '200 OK (Open)'
                    : '503 Feature Disabled'}
                </div>
              </div>
            </div>

            {FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id] && (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 space-y-2.5 text-xs">
                <div className="font-bold text-slate-300">المسارات ونقاط API المرتبطة:</div>
                <div className="text-slate-400">
                  المسار العام:{' '}
                  <span className="font-mono text-cyan-300" dir="ltr">
                    {FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id].routePath}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id].apiEndpoints.map((ep) => (
                    <span
                      key={ep}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-slate-200"
                    >
                      {ep}
                    </span>
                  ))}
                </div>
                {FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id].adminShortcut && onNavigateSection && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        const shortcut = FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id].adminShortcut!;
                        setInspectFeature(null);
                        onNavigateSection(shortcut.section);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2 text-xs font-black text-white hover:bg-cyan-500 cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{FEATURE_ADMIN_ROUTE_MAP[inspectFeature.id].adminShortcut!.label}</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              ملاحظة أمان: إجراء هذه المعاينة لا يغيّر حالة الميزة للعامة ولا يكشفها للمستخدمين العاديين.
            </div>
          </div>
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
