import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from 'firebase/messaging';
import type { PublicPushConfig, PushDevicePublicRecord } from '../types/krypton.ts';
import { apiJson, getAuthHeaders } from './api.ts';
import { firebaseApp } from './firebase.ts';

const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';

export interface PushCapabilityReport {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  platform: 'android' | 'ios' | 'windows' | 'macos' | 'linux' | 'web';
  browser: string;
  isStandalonePwa: boolean;
  isIosNonStandalone: boolean;
  reason?: string;
}

export interface ForegroundPushMessage {
  title: string;
  body: string;
  imageUrl?: string | null;
  clickUrl?: string | null;
  campaignId?: string;
}

const seenForegroundIds = new Map<string, number>();

export function detectPushCapabilities(): PushCapabilityReport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      platform: 'web',
      browser: 'unknown',
      isStandalonePwa: false,
      isIosNonStandalone: false,
      reason: 'بيئة الخادم لا تدعم إشعارات المتصفح.',
    };
  }

  const ua = navigator.userAgent || '';
  const isAndroid = /Android/i.test(ua);
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isWindows = /Windows/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua) && !isIos;
  const isLinux = /Linux/i.test(ua) && !isAndroid;

  const platform: PushCapabilityReport['platform'] = isAndroid
    ? 'android'
    : isIos
    ? 'ios'
    : isWindows
    ? 'windows'
    : isMac
    ? 'macos'
    : isLinux
    ? 'linux'
    : 'web';

  const browser = /SamsungBrowser/i.test(ua)
    ? 'samsung_internet'
    : /Edg\//i.test(ua)
    ? 'edge'
    : /Firefox\//i.test(ua)
    ? 'firefox'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
    ? 'chrome'
    : /Safari\//i.test(ua) && !/Chrome\//i.test(ua)
    ? 'safari'
    : 'browser';

  const isStandalonePwa =
    Boolean((navigator as { standalone?: boolean }).standalone) ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;

  const isIosNonStandalone = isIos && !isStandalonePwa;

  if (!window.isSecureContext && window.location.hostname !== 'localhost') {
    return {
      supported: false,
      permission: 'unsupported',
      platform,
      browser,
      isStandalonePwa,
      isIosNonStandalone,
      reason: 'تتطلب إشعارات الويب اتصالاً آمناً عبر HTTPS.',
    };
  }

  if (isIosNonStandalone) {
    return {
      supported: false,
      permission: 'Notification' in window ? Notification.permission : 'unsupported',
      platform,
      browser,
      isStandalonePwa,
      isIosNonStandalone: true,
      reason:
        'على أجهزة iPhone / iPad، يجب أولاً تثبيت التطبيق عبر "إضافة إلى الشاشة الرئيسية" (iOS 16.4+) لتفعيل إشعارات Web Push.',
    };
  }

  const hasWebApis =
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window;

  if (!hasWebApis) {
    return {
      supported: false,
      permission: 'unsupported',
      platform,
      browser,
      isStandalonePwa,
      isIosNonStandalone,
      reason: 'هذا المتصفح لا يدعم Web Push Notifications أو Service Workers.',
    };
  }

  return {
    supported: true,
    permission: Notification.permission,
    platform,
    browser,
    isStandalonePwa,
    isIosNonStandalone: false,
  };
}

export async function fetchPublicPushConfig(): Promise<PublicPushConfig> {
  return apiJson<PublicPushConfig>('/api/push/config');
}

export async function fetchMyPushDevices(
  authToken?: string | null
): Promise<PushDevicePublicRecord[]> {
  const res = await apiJson<{ devices: PushDevicePublicRecord[] }>('/api/push/my-devices', {
    headers: getAuthHeaders(authToken),
  });
  return Array.isArray(res?.devices) ? res.devices : [];
}

async function resolveMessagingInstance(): Promise<Messaging | null> {
  const supported = await isSupported().catch(() => false);
  if (!supported) return null;
  return getMessaging(firebaseApp);
}

async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(FCM_SW_URL, {
    scope: FCM_SW_SCOPE,
  });
  await registration.update().catch(() => {});
  return registration;
}

export async function enablePushNotifications(params: {
  authToken?: string | null;
} = {}): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  devices?: PushDevicePublicRecord[];
  error?: string;
}> {
  const cap = detectPushCapabilities();
  if (!cap.supported) {
    return {
      ok: false,
      permission: cap.permission,
      error: cap.reason || 'المتصفح الحالي لا يدعم الإشعارات.',
    };
  }

  const messaging = await resolveMessagingInstance();
  if (!messaging) {
    return {
      ok: false,
      permission: cap.permission,
      error: 'Firebase Cloud Messaging غير مدعوم في هذا المتصفح.',
    };
  }

  const envVapid = (
    import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
  )?.trim();
  const serverConfig = await fetchPublicPushConfig().catch(() => null);
  const vapidKey = envVapid || serverConfig?.vapidPublicKey || '';

  if (!vapidKey || vapidKey.length < 20) {
    return {
      ok: false,
      permission: cap.permission,
      error:
        'مفتاح Web Push VAPID غير مضبوط حالياً في إعدادات المشروع (VITE_FIREBASE_VAPID_KEY). تواصل مع الإدارة لإتمام التهيئة.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      error:
        permission === 'denied'
          ? 'تم رفض إذن الإشعارات من المتصفح. يمكنك إعادة تفعيله من إعدادات الموقع (أيقونة القفل بجانب الرابط).'
          : 'لم يتم منح إذن الإشعارات.',
    };
  }

  const swReg = await registerFcmServiceWorker();
  const fcmToken = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  });

  if (!fcmToken || fcmToken.length < 20) {
    return {
      ok: false,
      permission,
      error: 'تعذّر الحصول على رمز FCM من خادم Firebase. حاول مرة أخرى.',
    };
  }

  const saveRes = await apiJson<{
    ok: boolean;
    devices?: PushDevicePublicRecord[];
    error?: string;
  }>('/api/push/subscribe', {
    method: 'POST',
    headers: getAuthHeaders(params.authToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fcmToken,
      platform: cap.platform,
      browser: cap.browser,
    }),
  });

  return {
    ok: Boolean(saveRes.ok),
    permission,
    devices: saveRes.devices,
    error: saveRes.error,
  };
}

export async function disablePushNotifications(params: {
  authToken?: string | null;
  subscriptionId?: string;
} = {}): Promise<{ ok: boolean; devices?: PushDevicePublicRecord[]; error?: string }> {
  let currentToken: string | undefined;

  if (!params.subscriptionId) {
    try {
      const cap = detectPushCapabilities();
      const messaging = cap.supported ? await resolveMessagingInstance() : null;
      if (messaging && cap.permission === 'granted') {
        const reg = await navigator.serviceWorker.getRegistration(FCM_SW_SCOPE);
        const envVapid = (
          import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
        )?.trim();
        const serverCfg = !envVapid ? await fetchPublicPushConfig().catch(() => null) : null;
        const vapidKey = envVapid || serverCfg?.vapidPublicKey || '';
        if (reg && vapidKey) {
          currentToken = await getToken(messaging, {
            vapidKey,
            serviceWorkerRegistration: reg,
          }).catch(() => undefined);
          await deleteToken(messaging).catch(() => {});
        }
      }
    } catch {
      // Fall back to deactivating user subscriptions via backend
    }
  }

  const res = await apiJson<{
    ok: boolean;
    devices?: PushDevicePublicRecord[];
    error?: string;
  }>('/api/push/unsubscribe', {
    method: 'POST',
    headers: getAuthHeaders(params.authToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      subscriptionId: params.subscriptionId,
      fcmToken: currentToken,
    }),
  });

  return {
    ok: Boolean(res.ok),
    devices: res.devices,
    error: res.error,
  };
}

export async function subscribeForegroundPushMessages(
  onReceive: (msg: ForegroundPushMessage) => void
): Promise<() => void> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return () => {};
  }
  if (Notification.permission !== 'granted') {
    return () => {};
  }
  const messaging = await resolveMessagingInstance();
  if (!messaging) return () => {};

  const unsubscribe = onMessage(messaging, (payload) => {
    const campaignId = payload.data?.campaignId || payload.data?.campaignKey || '';
    if (campaignId) {
      const now = Date.now();
      for (const [k, exp] of seenForegroundIds.entries()) {
        if (exp <= now) seenForegroundIds.delete(k);
      }
      if (seenForegroundIds.has(campaignId)) return;
      seenForegroundIds.set(campaignId, now + 120_000);
    }

    const title = payload.notification?.title || payload.data?.title || 'KRYPTON FF';
    const body = payload.notification?.body || payload.data?.body || '';
    const imageUrl = payload.notification?.image || payload.data?.imageUrl || null;
    const clickUrl = payload.data?.clickUrl || payload.fcmOptions?.link || '/';

    if (body || title) {
      onReceive({ title, body, imageUrl, clickUrl, campaignId });
    }
  });

  return unsubscribe;
}
