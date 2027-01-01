import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiUrl, getAuthHeaders, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersDateTime } from '../lib/dateTime.ts';
import { useI18n } from '../lib/i18n.ts';
import type {
  PushCampaignRecord,
  PushOverviewResponse,
  PushTemplateId,
} from '../types/krypton.ts';

interface AdminPushNotificationsPanelProps {
  authToken: string | null;
}

interface PushTemplatePreset {
  id: PushTemplateId;
  badge: string;
  titleAr: string;
  bodyAr: string;
  titleEn: string;
  bodyEn: string;
  titleFr: string;
  bodyFr: string;
  clickUrl: string;
}

const PUSH_TEMPLATES: PushTemplatePreset[] = [
  {
    id: 'krypton_update',
    badge: 'KRYPTON FF UPDATE',
    titleAr: 'تحديث جديد في KRYPTON FF ⚡',
    bodyAr: 'تمت ترقية محرك فحص الحسابات وإضافة تحسينات جديدة على الأداء والسرعة.',
    titleEn: 'New KRYPTON FF Update ⚡',
    bodyEn: 'We upgraded the account lookup engine with faster, more reliable telemetry.',
    titleFr: 'Nouvelle mise à jour KRYPTON FF ⚡',
    bodyFr: 'Le moteur de vérification a été amélioré pour des résultats plus rapides.',
    clickUrl: '/',
  },
  {
    id: 'krypton_maintenance',
    badge: 'KRYPTON FF MAINTENANCE',
    titleAr: 'تنبيه صيانة مجدولة 🛠️',
    bodyAr: 'نجري حالياً صيانة سريعة لتحسين استقرار خدمات الفحص. سنعود للعمل بأقصى سرعة خلال دقائق.',
    titleEn: 'Scheduled Maintenance Notice 🛠️',
    bodyEn: 'We are performing quick maintenance to keep account lookups stable and fast.',
    titleFr: 'Maintenance programmée 🛠️',
    bodyFr: 'Une maintenance rapide est en cours pour améliorer la stabilité du service.',
    clickUrl: '/',
  },
  {
    id: 'service_restored',
    badge: 'SERVICE RESTORED',
    titleAr: 'تمت استعادة الخدمة بالكامل ✅',
    bodyAr: 'جميع مزوّدات فحص Free Fire وبطاقات DNA تعمل الآن بكفاءة كاملة في KRYPTON FF.',
    titleEn: 'All Services Fully Restored ✅',
    bodyEn: 'Free Fire lookup providers and DNA cards are back online at full speed.',
    titleFr: 'Services rétablis ✅',
    bodyFr: 'Tous les services Free Fire et cartes DNA fonctionnent de nouveau normalement.',
    clickUrl: '/freefire',
  },
  {
    id: 'krypton_news',
    badge: 'KRYPTON FF NEWS',
    titleAr: 'أخبار وإعلانات KRYPTON FF 📢',
    bodyAr: 'تحقق من آخر الإضافات والأدوات الجديدة المتاحة الآن داخل حسابك في KRYPTON FF.',
    titleEn: 'KRYPTON FF News & Highlights 📢',
    bodyEn: 'Check out the latest tools and announcements now live inside KRYPTON FF.',
    titleFr: 'Actualités KRYPTON FF 📢',
    bodyFr: 'Découvrez les dernières nouveautés et outils disponibles sur KRYPTON FF.',
    clickUrl: '/',
  },
  {
    id: 'custom_admin',
    badge: 'Custom Admin AR/EN/FR',
    titleAr: 'إشعار خاص من إدارة KRYPTON FF',
    bodyAr: 'اكتب رسالتك المخصصة هنا بالعربية أو الإنجليزية أو الفرنسية...',
    titleEn: 'Custom KRYPTON FF Notice',
    bodyEn: 'Write your custom announcement here...',
    titleFr: 'Message personnalisé KRYPTON FF',
    bodyFr: 'Rédigez votre annonce personnalisée ici...',
    clickUrl: '/',
  },
];

export function AdminPushNotificationsPanel({
  authToken,
}: AdminPushNotificationsPanelProps) {
  const { lang } = useI18n();
  const isAr = lang === 'ar';

  const [overview, setOverview] = useState<PushOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sendingMode, setSendingMode] = useState<'broadcast' | 'test_device' | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [cleaningTokens, setCleaningTokens] = useState(false);

  const [templateId, setTemplateId] = useState<PushTemplateId>('krypton_update');
  const [title, setTitle] = useState(PUSH_TEMPLATES[0].titleAr);
  const [body, setBody] = useState(PUSH_TEMPLATES[0].bodyAr);
  const [imageUrl, setImageUrl] = useState('');
  const [clickUrl, setClickUrl] = useState('/');
  const [confirmBroadcastOpen, setConfirmBroadcastOpen] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(apiUrl('/api/admin/push/overview'), {
        credentials: 'include',
        cache: 'no-store',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<PushOverviewResponse & { error?: string }>(res);
      if (parsed.ok && parsed.data) {
        setOverview(parsed.data);
      } else {
        setFeedback({
          type: 'error',
          text: parsed.data?.error || 'تعذّر تحميل بيانات إشعارات Web Push.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'فشل الاتصال بالخادم.',
      });
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const applyTemplate = (preset: PushTemplatePreset) => {
    setTemplateId(preset.id);
    if (lang === 'en') {
      setTitle(preset.titleEn);
      setBody(preset.bodyEn);
    } else if (lang === 'fr') {
      setTitle(preset.titleFr);
      setBody(preset.bodyFr);
    } else {
      setTitle(preset.titleAr);
      setBody(preset.bodyAr);
    }
    setClickUrl(preset.clickUrl);
    setFeedback(null);
  };

  const executeSend = async (mode: 'broadcast' | 'test_device') => {
    setFeedback(null);
    setSendingMode(mode);
    setConfirmBroadcastOpen(false);
    try {
      const res = await fetch(apiUrl('/api/admin/push/send'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          templateId,
          imageUrl: imageUrl.trim() || null,
          clickUrl: clickUrl.trim() || '/',
          mode,
        }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        campaign?: PushCampaignRecord;
        batchesSent?: number;
        overview?: PushOverviewResponse;
      }>(res);

      if (parsed.ok && parsed.data?.campaign) {
        if (parsed.data.overview) setOverview(parsed.data.overview);
        const c = parsed.data.campaign;
        setFeedback({
          type: c.status === 'failed' ? 'error' : c.status === 'partial' ? 'info' : 'success',
          text:
            mode === 'test_device'
              ? `تم إرسال الاختبار إلى أجهزة المدير (${c.successCount}/${c.targetedCount} ناجح).`
              : `تم البث اليدوي: استلم ${c.successCount} من أصل ${c.targetedCount} جهاز (فشل ${c.failureCount}، تعطيل تلقائي لـ ${c.invalidatedCount} توكن منتهٍ).`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: parsed.data?.error || 'تعذّر إرسال إشعار Web Push.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الإرسال.',
      });
    } finally {
      setSendingMode(null);
    }
  };

  const handleRetryFailed = async (campaignId: string) => {
    setFeedback(null);
    setRetryingId(campaignId);
    try {
      const res = await fetch(apiUrl('/api/admin/push/retry-failed'), {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(authToken, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ campaignId }),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        campaign?: PushCampaignRecord;
        overview?: PushOverviewResponse;
      }>(res);

      if (parsed.ok && parsed.data?.campaign) {
        if (parsed.data.overview) setOverview(parsed.data.overview);
        const c = parsed.data.campaign;
        setFeedback({
          type: c.successCount > 0 ? 'success' : 'error',
          text: `نتيجة إعادة المحاولة: نجح ${c.successCount} من أصل ${c.targetedCount} جهاز.`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: parsed.data?.error || 'تعذّر إعادة المحاولة.',
        });
      }
    } finally {
      setRetryingId(null);
    }
  };

  const handleCleanupInvalidTokens = async () => {
    setFeedback(null);
    setCleaningTokens(true);
    try {
      const res = await fetch(apiUrl('/api/admin/push/invalid-tokens'), {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(authToken),
      });
      const parsed = await readJsonSafe<{
        ok?: boolean;
        error?: string;
        removedCount?: number;
        overview?: PushOverviewResponse;
      }>(res);
      if (parsed.ok && parsed.data) {
        if (parsed.data.overview) setOverview(parsed.data.overview);
        setFeedback({
          type: 'success',
          text: `تم تنظيف وحذف ${parsed.data.removedCount ?? 0} اشتراك غير نشط أو منتهي الصلاحية.`,
        });
      } else {
        setFeedback({
          type: 'error',
          text: parsed.data?.error || 'تعذّر تنظيف التوكنات.',
        });
      }
    } finally {
      setCleaningTokens(false);
    }
  };

  const stats = overview?.stats;
  const cfg = overview?.configStatus;
  const history = overview?.history || [];
  const formValid = title.trim().length >= 2 && body.trim().length >= 2;

  return (
    <div className="space-y-6">
      {/* Header + Honest Server Config Banner */}
      <div className="rounded-2xl border border-orange-500/30 bg-gradient-to-br from-[#0E1326] via-[#0B0F1F] to-[#160D08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-orange-500/40 bg-orange-500/15 text-orange-400">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-white">
                KRYPTON FF PUSH NOTIFICATIONS
              </h2>
              <p className="text-xs text-[#94A3B8]">
                {isAr
                  ? 'إرسال إشعارات Web Push حقيقية عبر Firebase Cloud Messaging (تحكم يدوي 100% للمدير فقط).'
                  : 'Real Firebase Cloud Messaging Web Push Console (100% Manual Admin Control Only).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/35 bg-orange-500/10 px-2.5 py-1 text-[11px] font-bold text-orange-300">
              <ShieldAlert className="h-3.5 w-3.5" />
              {isAr ? 'إرسال يدوي حصري — بدون إرسال تلقائي' : 'Manual Only — Zero Auto-Push'}
            </span>
            <button
              type="button"
              onClick={() => void fetchOverview()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 text-xs font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Honest Env / FCM Status Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#94A3B8]">Firebase Project ID</span>
            <span className="font-mono-tabular font-bold text-cyan-300">
              {cfg?.messagingProjectId || 'glass-booking-v1w5c'}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#94A3B8]">Web VAPID Key (Client)</span>
            <span
              className={`font-bold ${
                cfg?.vapidConfigured ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {cfg?.vapidConfigured ? 'Configured ✓' : 'Missing VITE_FIREBASE_VAPID_KEY'}
            </span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#080B16]/80 px-3.5 py-2.5 flex items-center justify-between">
            <span className="text-[#94A3B8]">FCM Server Sender</span>
            <span
              className={`font-bold ${
                cfg?.fcmServerConfigured ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {cfg?.fcmServerConfigured
                ? 'Configured ✓'
                : 'Missing FIREBASE_SERVICE_ACCOUNT_JSON'}
            </span>
          </div>
        </div>

        {cfg && (!cfg.vapidConfigured || !cfg.fcmServerConfigured) && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="space-y-1 leading-relaxed">
              <div className="font-bold">
                {isAr
                  ? 'تهيئة متغيرات بيئة FCM مطلوبة للإرسال الحقيقي على المتصفح:'
                  : 'FCM Environment Variables Required for Real Delivery:'}
              </div>
              <p className="text-amber-100/90">
                {!cfg.vapidConfigured && (
                  <span className="block">
                    • أضف <code className="font-mono-tabular text-white">VITE_FIREBASE_VAPID_KEY</code> من Firebase Console ← Cloud Messaging ← Web Push certificates.
                  </span>
                )}
                {!cfg.fcmServerConfigured && (
                  <span className="block">
                    • أضف <code className="font-mono-tabular text-white">FIREBASE_SERVICE_ACCOUNT_JSON</code> في متغيرات الخادم (Vercel) لتمكين الإرسال الفعلي عبر Firebase Admin Messaging.
                  </span>
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
            feedback.type === 'success'
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
              : feedback.type === 'error'
              ? 'border-red-400/35 bg-red-500/10 text-red-200'
              : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* SECTION B (TOP SUMMARY) — Subscriber Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
          <div className="text-[#94A3B8] flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-cyan-400" />
            <span>{isAr ? 'إجمالي الأجهزة' : 'Total Devices'}</span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono-tabular text-white">
            {stats?.totalDevices ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
          <div className="text-[#94A3B8] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>{isAr ? 'أجهزة نشطة' : 'Active Devices'}</span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono-tabular text-emerald-400">
            {stats?.activeDevices ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
          <div className="text-[#94A3B8] flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-orange-400" />
            <span>{isAr ? 'مستخدمون فريدون' : 'Unique Users'}</span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono-tabular text-orange-300">
            {stats?.uniqueUsers ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
          <div className="text-[#94A3B8] flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            <span>{isAr ? 'توكنات معطّلة' : 'Invalid / Inactive'}</span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono-tabular text-amber-300">
            {stats?.invalidTokensCount ?? 0}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#0E1326] p-3.5">
          <div className="text-[#94A3B8] flex items-center gap-1.5">
            <Bell className="h-3.5 w-3.5 text-[#00E5FF]" />
            <span>{isAr ? 'الحملات المرسلة' : 'Campaigns Sent'}</span>
          </div>
          <div className="mt-1.5 text-xl font-extrabold font-mono-tabular text-white">
            {stats?.campaignsSent ?? 0}
          </div>
        </div>
      </div>

      {/* SECTION A — COMPOSER + LIVE PREVIEW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Composer Form */}
        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-orange-400" />
              <span>{isAr ? 'منشئ إشعار Push اليدوي' : 'Manual Push Composer'}</span>
            </h3>
            <span className="text-[11px] text-[#94A3B8]">
              {isAr ? 'قوالب جاهزة سريعة:' : 'Quick Templates:'}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {PUSH_TEMPLATES.map((preset) => {
              const selected = templateId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyTemplate(preset)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    selected
                      ? 'border-orange-400/60 bg-orange-500/20 text-orange-200'
                      : 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {preset.badge}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#CBD5E1]">
                {isAr ? 'عنوان الإشعار (2 - 100 حرف)' : 'Notification Title'}
              </label>
              <span className="font-mono-tabular text-[10px] text-[#64748B]">
                {title.length}/100
              </span>
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              placeholder={isAr ? 'أدخل عنوان الإشعار...' : 'Enter push title...'}
              className="w-full min-h-[40px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-white"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-[#CBD5E1]">
                {isAr ? 'نص الإشعار (2 - 500 حرف)' : 'Notification Body'}
              </label>
              <span className="font-mono-tabular text-[10px] text-[#64748B]">
                {body.length}/500
              </span>
            </div>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={500}
              placeholder={isAr ? 'اكتب محتوى الرسالة للمشتركين...' : 'Write notification message...'}
              className="w-full rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2.5 text-white resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="font-semibold text-[#CBD5E1] flex items-center gap-1.5">
                <ImageIcon className="h-3.5 w-3.5 text-[#00E5FF]" />
                <span>{isAr ? 'رابط صورة اختياري (HTTPS)' : 'Optional Image URL (HTTPS)'}</span>
              </label>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                dir="ltr"
                className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-white font-mono-tabular"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-semibold text-[#CBD5E1] flex items-center gap-1.5">
                <ExternalLink className="h-3.5 w-3.5 text-orange-400" />
                <span>{isAr ? 'رابط الفتح عند النقر' : 'Click Redirect URL'}</span>
              </label>
              <input
                value={clickUrl}
                onChange={(e) => setClickUrl(e.target.value)}
                placeholder="/ or https://..."
                dir="ltr"
                className="w-full min-h-[38px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-white font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              disabled={!formValid || sendingMode !== null}
              onClick={() => void executeSend('test_device')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer"
            >
              {sendingMode === 'test_device' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Smartphone className="h-4 w-4" />
              )}
              <span>
                {isAr ? 'إرسال اختبار لجهازي (Test Admin Device)' : 'Send Test to My Device'}
              </span>
            </button>

            <button
              type="button"
              disabled={!formValid || sendingMode !== null}
              onClick={() => setConfirmBroadcastOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#FF3D00] px-5 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-500/20 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {sendingMode === 'broadcast' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                {isAr
                  ? `بث إشعار لجميع المشتركين (${stats?.activeDevices ?? 0})`
                  : `Broadcast to All Subscribers (${stats?.activeDevices ?? 0})`}
              </span>
            </button>
          </div>
        </div>

        {/* Live Preview Card */}
        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold text-white">
              {isAr ? 'معاينة الإشعار الحيّة (Live Preview)' : 'Live Notification Preview'}
            </span>
            <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-[#94A3B8]">
              Chrome / Android Push
            </span>
          </div>

          <div className="rounded-2xl border border-white/15 bg-[#080B16] p-4 space-y-3 shadow-xl">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <div className="flex items-center gap-2">
                <img
                  src="/favicon.svg"
                  alt="KRYPTON FF"
                  className="h-4 w-4 rounded-sm"
                />
                <span className="font-semibold text-orange-300">KRYPTON FF</span>
                <span>·</span>
                <span>الآن</span>
              </div>
              <span className="font-mono-tabular text-[10px] text-[#64748B]">
                {clickUrl.trim() || '/'}
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-sm font-bold text-white break-words">
                {title.trim() || (isAr ? 'عنوان الإشعار' : 'Notification Title')}
              </div>
              <p className="text-xs text-[#CBD5E1] leading-relaxed break-words">
                {body.trim() || (isAr ? 'سيظهر نص الإشعار هنا...' : 'Notification body preview...')}
              </p>
            </div>

            {imageUrl.trim().startsWith('https://') && (
              <div className="overflow-hidden rounded-xl border border-white/10 bg-black/40 max-h-40">
                <img
                  src={imageUrl.trim()}
                  alt="Push preview"
                  className="w-full h-32 object-cover"
                />
              </div>
            )}
          </div>

          {overview?.lastSent && (
            <div className="rounded-xl border border-white/10 bg-[#080B16]/70 p-3.5 text-[11px] space-y-1">
              <div className="text-[#94A3B8] font-semibold">
                {isAr ? 'آخر حملة تم إرسالها:' : 'Last Sent Campaign:'}
              </div>
              <div className="font-bold text-white truncate">{overview.lastSent.title}</div>
              <div className="text-[#94A3B8] flex flex-wrap gap-x-3 gap-y-1 font-mono-tabular">
                <span>
                  {overview.lastSent.successCount}/{overview.lastSent.targetedCount} OK
                </span>
                <span>· {overview.lastSent.mode}</span>
                <span>· {formatAlgiersDateTime(overview.lastSent.createdAt, { includeTz: true })}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION C — CAMPAIGN HISTORY & TOKEN MAINTENANCE */}
      <div className="rounded-2xl border border-white/10 bg-[#0E1326] p-5 space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-white">
            {isAr ? 'سجل حملات الإشعارات وإدارة التوكنات' : 'Campaign History & Token Cleanup'}
          </h3>
          <button
            type="button"
            disabled={cleaningTokens || (stats?.inactiveDevices ?? 0) === 0}
            onClick={() => void handleCleanupInvalidTokens()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2 font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-45 cursor-pointer"
          >
            {cleaningTokens ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            <span>
              {isAr
                ? `تنظيف التوكنات المعطلة (${stats?.inactiveDevices ?? 0})`
                : `Purge Inactive Tokens (${stats?.inactiveDevices ?? 0})`}
            </span>
          </button>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#080B16]/70 p-6 text-center text-[#94A3B8]">
            {isAr
              ? 'لم يتم إرسال أي حملة إشعارات يدوية بعد.'
              : 'No manual push campaigns have been sent yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-white/10 text-[11px] text-[#94A3B8]">
                  <th className="py-2.5 px-2 text-start">{isAr ? 'الإشعار' : 'Notification'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'النمط' : 'Mode'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'النتيجة' : 'Delivery'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-2 text-start">{isAr ? 'التاريخ' : 'Sent At'}</th>
                  <th className="py-2.5 px-2 text-end">{isAr ? 'إجراء' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-2 max-w-xs">
                      <div className="font-bold text-white truncate">{c.title}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">{c.body}</div>
                      {c.errorSummary && (
                        <div className="text-[10px] text-amber-300 mt-0.5 truncate">
                          {c.errorSummary}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <span className="rounded-md border border-white/10 bg-[#080B16] px-2 py-0.5 font-mono-tabular text-[10px] text-[#CBD5E1]">
                        {c.mode}
                      </span>
                    </td>
                    <td className="py-3 px-2 font-mono-tabular text-[11px]">
                      <span className="text-emerald-400 font-bold">{c.successCount}</span>
                      <span className="text-[#64748B]"> / {c.targetedCount}</span>
                      {c.invalidatedCount > 0 && (
                        <div className="text-[10px] text-amber-300">
                          -{c.invalidatedCount} invalid
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          c.status === 'sent'
                            ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-300'
                            : c.status === 'partial'
                            ? 'border-amber-400/30 bg-amber-500/15 text-amber-300'
                            : 'border-red-400/30 bg-red-500/15 text-red-300'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-2 font-mono-tabular text-[10px] text-[#94A3B8]">
                      <div>{formatAlgiersDateTime(c.createdAt, { includeTz: true })}</div>
                      <div className="truncate max-w-[140px]">{c.sentByEmail}</div>
                    </td>
                    <td className="py-3 px-2 text-end">
                      {(c.failedSubscriptionIds?.length || 0) > 0 && (
                        <button
                          type="button"
                          disabled={retryingId === c.id}
                          onClick={() => void handleRetryFailed(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 cursor-pointer"
                        >
                          {retryingId === c.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3 w-3" />
                          )}
                          <span>{isAr ? 'إعادة الفاشلة' : 'Retry'}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal Before Global Broadcast */}
      {confirmBroadcastOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-orange-500/40 bg-[#0E1326] p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-sm font-extrabold text-white flex items-center gap-2">
                <Bell className="h-4 w-4 text-orange-400" />
                <span>
                  {isAr ? 'تأكيد بث الإشعار لجميع المشتركين' : 'Confirm Global Push Broadcast'}
                </span>
              </h4>
              <button
                type="button"
                onClick={() => setConfirmBroadcastOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#080B16] p-3.5 space-y-2">
              <div className="text-[11px] text-orange-300 font-bold">
                {isAr
                  ? `سيصل هذا الإشعار فوراً إلى ${stats?.activeDevices ?? 0} جهاز نشط (${stats?.uniqueUsers ?? 0} مستخدم).`
                  : `This will immediately notify ${stats?.activeDevices ?? 0} active devices (${stats?.uniqueUsers ?? 0} users).`}
              </div>
              <div className="font-bold text-white">{title.trim()}</div>
              <p className="text-[#CBD5E1] leading-relaxed">{body.trim()}</p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmBroadcastOpen(false)}
                className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 font-semibold text-[#CBD5E1] hover:text-white cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void executeSend('broadcast')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF7A00] to-[#FF3D00] px-5 py-2 font-extrabold text-white hover:brightness-110 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isAr ? 'تأكيد وإرسال الآن' : 'Confirm & Send Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
