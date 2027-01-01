import {
  AlertCircle,
  Bell,
  BellOff,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatAlgiersDate } from '../lib/dateTime.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  detectPushCapabilities,
  disablePushNotifications,
  enablePushNotifications,
  fetchMyPushDevices,
  fetchPublicPushConfig,
  type PushCapabilityReport,
} from '../lib/pushClient.ts';
import type { AuthUser, PublicPushConfig, PushDevicePublicRecord } from '../types/krypton.ts';

interface PushNotificationButtonProps {
  currentUser: AuthUser | null;
  authToken: string | null;
  onRequireAuth?: () => void;
  compact?: boolean;
}

export function PushNotificationButton({
  currentUser,
  authToken,
  onRequireAuth,
  compact = false,
}: PushNotificationButtonProps) {
  const { lang } = useI18n();
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const [capabilities, setCapabilities] = useState<PushCapabilityReport>(() =>
    detectPushCapabilities()
  );
  const [pushConfig, setPushConfig] = useState<PublicPushConfig | null>(null);
  const [devices, setDevices] = useState<PushDevicePublicRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [disablingId, setDisablingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const loadState = useCallback(async () => {
    setCapabilities(detectPushCapabilities());
    setLoading(true);
    try {
      const cfg = await fetchPublicPushConfig().catch(() => null);
      if (cfg) setPushConfig(cfg);
      if (currentUser && authToken) {
        const list = await fetchMyPushDevices(authToken).catch(() => []);
        setDevices(list);
      } else if (currentUser) {
        const list = await fetchMyPushDevices(null).catch(() => []);
        setDevices(list);
      } else {
        setDevices([]);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken, currentUser]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const activeDevices = devices.filter((d) => d.isActive);
  const isEnabledForUser =
    capabilities.permission === 'granted' && activeDevices.length > 0;
  const vapidReady =
    Boolean(pushConfig?.vapidConfigured) ||
    Boolean((import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim());

  const handleEnableClick = async () => {
    setStatusMessage(null);
    if (!currentUser) {
      onRequireAuth?.();
      setStatusMessage({
        type: 'info',
        text: isAr
          ? 'يرجى تسجيل الدخول أولاً لربط جهازك بإشعارات KRYPTON FF.'
          : isFr
          ? 'Connectez-vous pour activer les notifications sur cet appareil.'
          : 'Please sign in first to link this device to KRYPTON FF notifications.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await enablePushNotifications({ authToken });
      setCapabilities(detectPushCapabilities());
      if (res.ok) {
        if (res.devices) setDevices(res.devices);
        else await loadState();
        setStatusMessage({
          type: 'success',
          text: isAr
            ? 'تم تفعيل إشعارات KRYPTON FF على هذا الجهاز بنجاح! ستصلك تنبيهات الإدارة المهمة فقط.'
            : isFr
            ? 'Notifications KRYPTON FF activées avec succès sur cet appareil.'
            : 'KRYPTON FF notifications enabled on this device! You will receive manual admin updates only.',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text:
            res.error ||
            (isAr
              ? 'تعذّر تفعيل الإشعارات على هذا المتصفح.'
              : 'Could not enable notifications on this browser.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isAr
            ? 'حدث خطأ أثناء تفعيل الإشعارات.'
            : 'Unexpected error enabling notifications.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDisable = async (subscriptionId?: string) => {
    if (!currentUser) return;
    setStatusMessage(null);
    setDisablingId(subscriptionId || 'all');
    try {
      const res = await disablePushNotifications({ authToken, subscriptionId });
      setCapabilities(detectPushCapabilities());
      if (res.ok) {
        if (res.devices) setDevices(res.devices);
        else await loadState();
        setStatusMessage({
          type: 'info',
          text: subscriptionId
            ? isAr
              ? 'تم إيقاف الإشعارات عن الجهاز المحدد.'
              : 'Notifications disabled for the selected device.'
            : isAr
            ? 'تم إيقاف إشعارات Web Push عن جميع أجهزتك المسجّلة.'
            : 'Web Push notifications disabled on your registered devices.',
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: res.error || (isAr ? 'تعذّر إيقاف الإشعارات.' : 'Failed to disable notifications.'),
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to disable notifications.',
      });
    } finally {
      setDisablingId(null);
    }
  };

  const enableButtonLabel = isAr
    ? 'تفعيل إشعارات KRYPTON FF 🔔'
    : isFr
    ? 'Activer les notifications KRYPTON FF 🔔'
    : 'Enable KRYPTON FF Notifications 🔔';

  return (
    <div
      className={`rounded-2xl border border-orange-500/25 bg-[#0E1326]/90 ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-orange-500/35 bg-orange-500/15 text-orange-400">
              <Bell className="h-4.5 w-4.5" />
            </span>
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
                {isAr
                  ? 'إشعارات KRYPTON FF الفورية (Web Push)'
                  : isFr
                  ? 'Notifications Push KRYPTON FF'
                  : 'KRYPTON FF Web Push Notifications'}
              </h3>
              <p className="text-[11px] text-[#94A3B8]">
                {isAr
                  ? 'تُرسل فقط يدوياً من إدارة المنصة للتحديثات، الصيانة، وعودة الخدمات — بدون أي رسائل مزعجة أو تلقائية.'
                  : isFr
                  ? 'Envoyées uniquement manuellement par l’administration (mises à jour, maintenance, alertes). Aucun spam.'
                  : 'Sent strictly manually by KRYPTON FF admins for updates, maintenance, and service alerts — zero automated spam.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
              isEnabledForUser
                ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                : capabilities.permission === 'denied'
                ? 'border-red-400/35 bg-red-500/15 text-red-300'
                : 'border-white/10 bg-white/5 text-[#CBD5E1]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isEnabledForUser
                  ? 'bg-emerald-400'
                  : capabilities.permission === 'denied'
                  ? 'bg-red-400'
                  : 'bg-slate-400'
              }`}
            />
            {isEnabledForUser
              ? isAr
                ? `مفعّلة (${activeDevices.length})`
                : `Active (${activeDevices.length})`
              : capabilities.permission === 'denied'
              ? isAr
                ? 'مرفوضة من المتصفح'
                : 'Blocked in Browser'
              : isAr
              ? 'غير مفعّلة'
              : 'Not Enabled'}
          </span>

          <button
            type="button"
            onClick={() => void loadState()}
            disabled={loading}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#080B16] text-[#94A3B8] hover:text-white cursor-pointer"
            title={isAr ? 'تحديث الحالة' : 'Refresh status'}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Capability / Setup Warnings */}
      {!capabilities.supported && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold">
              {capabilities.isIosNonStandalone
                ? isAr
                  ? 'مطلوب تثبيت التطبيق على iOS'
                  : 'Install App Required on iOS'
                : isAr
                ? 'الإشعارات غير متاحة في هذه الجلسة'
                : 'Notifications Unavailable Here'}
            </p>
            <p className="text-amber-100/90 leading-relaxed">{capabilities.reason}</p>
          </div>
        </div>
      )}

      {capabilities.supported && capabilities.permission === 'denied' && (
        <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200 flex items-start gap-2.5">
          <BellOff className="h-4 w-4 shrink-0 mt-0.5 text-red-400" />
          <div className="space-y-1">
            <p className="font-semibold">
              {isAr
                ? 'أذونات الإشعارات محظورة في هذا المتصفح'
                : 'Browser Notification Permission Denied'}
            </p>
            <p className="text-red-100/85 leading-relaxed">
              {isAr
                ? 'لإعادة تفعيلها: اضغط على أيقونة القفل أو الإعدادات بجانب رابط الموقع في شريط المتصفح ← الأذونات ← الإشعارات ← السماح (Allow)، ثم اضغط على زر التفعيل أدناه.'
                : 'To re-enable: open the browser Site Settings (lock/tune icon next to the URL) -> Permissions -> Notifications -> Allow, then click the button below.'}
            </p>
          </div>
        </div>
      )}

      {capabilities.supported && pushConfig && !vapidReady && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
          <div>
            {isAr
              ? 'مفتاح التشفير العام Web Push VAPID غير مضبوط حالياً في إعدادات الخادم (VITE_FIREBASE_VAPID_KEY).'
              : 'Web Push VAPID public key is not yet configured in environment settings (VITE_FIREBASE_VAPID_KEY).'}
          </div>
        </div>
      )}

      {statusMessage && (
        <div
          className={`rounded-xl border p-3 text-xs flex items-start gap-2 ${
            statusMessage.type === 'success'
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
              : statusMessage.type === 'error'
              ? 'border-red-400/35 bg-red-500/10 text-red-200'
              : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Primary Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleEnableClick()}
          disabled={submitting || !capabilities.supported}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF7A00] via-[#FF5500] to-[#FF3D00] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-orange-500/20 hover:brightness-110 disabled:opacity-50 cursor-pointer transition"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Bell className="h-4 w-4" />
          )}
          <span>
            {activeDevices.length > 0 && capabilities.permission === 'granted'
              ? isAr
                ? 'تحديث / تسجيل هذا الجهاز'
                : 'Refresh / Link This Device'
              : enableButtonLabel}
          </span>
        </button>

        {currentUser && activeDevices.length > 0 && (
          <button
            type="button"
            onClick={() => void handleDisable()}
            disabled={disablingId !== null}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer transition"
          >
            {disablingId === 'all' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            <span>{isAr ? 'إيقاف الإشعارات' : 'Disable Notifications'}</span>
          </button>
        )}
      </div>

      {/* Registered Devices List (Masked Tokens Only) */}
      {currentUser && activeDevices.length > 0 && (
        <div className="space-y-2 pt-3 border-t border-white/10">
          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#CBD5E1]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
              {isAr ? 'الأجهزة المفعّلة على حسابك' : 'Active Subscribed Devices'}
            </span>
            <span className="font-mono-tabular">{activeDevices.length}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeDevices.map((dev) => (
              <div
                key={dev.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#080B16]/85 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Smartphone className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                  <div className="min-w-0">
                    <div className="font-bold text-white capitalize truncate">
                      {dev.platform} · {dev.browser}
                    </div>
                    <div className="text-[10px] text-[#94A3B8] font-mono-tabular truncate">
                      Token {dev.tokenPreview} · {formatAlgiersDate(dev.lastSeenAt)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDisable(dev.id)}
                  disabled={disablingId === dev.id}
                  className="shrink-0 rounded-lg border border-red-400/25 p-1.5 text-red-300 hover:bg-red-500/15 disabled:opacity-50 cursor-pointer"
                  title={isAr ? 'إلغاء هذا الجهاز' : 'Unsubscribe device'}
                >
                  {disablingId === dev.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
