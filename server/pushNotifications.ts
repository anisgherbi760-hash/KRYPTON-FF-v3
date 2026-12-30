import crypto from 'crypto';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type {
  PublicPushConfig,
  PushCampaignRecord,
  PushDevicePublicRecord,
  PushOverviewResponse,
  PushTemplateId,
} from '../src/types/krypton.ts';
import { getFirebaseProjectId } from './firebaseAuth.ts';
import { sanitizeProviderErrorText } from './providers/adapter.ts';
import {
  getDb,
  saveDb,
  type StoredPushSubscriptionRecord,
} from './store.ts';
import {
  appendPushCampaignInSupabase,
  isSupabaseConfigured,
  listPushCampaignsFromSupabase,
  listPushSubscriptionsFromSupabase,
  updatePushSubscriptionsBatchInSupabase,
  upsertPushSubscriptionInSupabase,
} from './supabase.ts';

const FIREBASE_MESSAGING_APP_NAME = 'krypton-ff-messaging';
export const FCM_MULTICAST_BATCH_SIZE = 500;
const DUPLICATE_CAMPAIGN_WINDOW_MS = 30_000;

const PERMANENT_INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/mismatched-credential',
  'registration-token-not-registered',
  'invalid-registration-token',
]);

export interface FcmMulticastDeliveryResult {
  responses: Array<{
    success: boolean;
    errorCode?: string;
    errorMessage?: string;
  }>;
}

export type PushDeliveryFn = (params: {
  tokens: string[];
  title: string;
  body: string;
  imageUrl?: string | null;
  clickUrl?: string | null;
  campaignId: string;
  campaignKey: string;
}) => Promise<FcmMulticastDeliveryResult>;

function parseServiceAccountFromEnv(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount & {
      private_key?: string;
      client_email?: string;
      project_id?: string;
    };
    const privateKey = parsed.privateKey || parsed.private_key;
    const clientEmail = parsed.clientEmail || parsed.client_email;
    const projectId = parsed.projectId || parsed.project_id || getFirebaseProjectId();
    if (!privateKey || !clientEmail || !projectId) {
      return null;
    }
    return {
      projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    };
  } catch {
    return null;
  }
}

export function getPublicVapidKey(): string | null {
  const key =
    process.env.VITE_FIREBASE_VAPID_KEY?.trim() ||
    process.env.FIREBASE_VAPID_KEY?.trim() ||
    '';
  return key.length >= 20 ? key : null;
}

export function isFcmServerConfigured(): boolean {
  if (parseServiceAccountFromEnv()) return true;
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) return true;
  return false;
}

export function getPublicPushConfig(): PublicPushConfig {
  const vapidPublicKey = getPublicVapidKey();
  return {
    vapidPublicKey,
    vapidConfigured: Boolean(vapidPublicKey),
    fcmServerConfigured: isFcmServerConfigured(),
    projectId: getFirebaseProjectId() || null,
  };
}

export function maskFcmToken(token: string): string {
  const clean = String(token || '').trim();
  if (clean.length <= 8) return '****';
  return `...${clean.slice(-6)}`;
}

export function toPublicPushDevice(
  sub: StoredPushSubscriptionRecord
): PushDevicePublicRecord {
  return {
    id: sub.id,
    userId: sub.userId,
    tokenPreview: maskFcmToken(sub.fcmToken),
    platform: sub.platform,
    browser: sub.browser,
    isActive: sub.isActive,
    lastFailureReason: sub.lastFailureReason ?? null,
    createdAt: sub.createdAt,
    updatedAt: sub.updatedAt,
    lastSeenAt: sub.lastSeenAt,
  };
}

export function normalizeSafeClickUrl(raw?: string | null): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (!raw || !raw.trim()) return { valid: true, value: null };
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('javascript:')) {
      return { valid: false, value: null, error: 'رابط التوجيه غير مسموح به.' };
    }
    return { valid: true, value: trimmed.slice(0, 300) };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        value: null,
        error: 'يجب أن يبدأ رابط التوجيه الخارجي بـ https:// أو بمسار / محلي.',
      };
    }
    return { valid: true, value: parsed.toString().slice(0, 400) };
  } catch {
    return { valid: false, value: null, error: 'صيغة رابط التوجيه غير صالحة.' };
  }
}

export function normalizeSafeImageUrl(raw?: string | null): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (!raw || !raw.trim()) return { valid: true, value: null };
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        valid: false,
        value: null,
        error: 'رابط صورة الإشعار يجب أن يكون بصيغة HTTPS صالحة.',
      };
    }
    return { valid: true, value: parsed.toString().slice(0, 500) };
  } catch {
    return { valid: false, value: null, error: 'صيغة رابط صورة الإشعار غير صالحة.' };
  }
}

async function loadAllSubscriptions(): Promise<StoredPushSubscriptionRecord[]> {
  if (isSupabaseConfigured()) {
    const res = await listPushSubscriptionsFromSupabase();
    if (res.ok) return res.subscriptions;
  }
  const db = getDb();
  return Array.isArray(db.pushSubscriptions) ? db.pushSubscriptions : [];
}

async function loadAllCampaigns(limit = 50): Promise<PushCampaignRecord[]> {
  if (isSupabaseConfigured()) {
    const res = await listPushCampaignsFromSupabase(limit);
    if (res.ok) return res.campaigns;
  }
  const db = getDb();
  const list = Array.isArray(db.pushNotificationCampaigns)
    ? db.pushNotificationCampaigns
    : [];
  return list.slice(0, limit);
}

async function persistCampaignRecord(campaign: PushCampaignRecord): Promise<void> {
  if (isSupabaseConfigured()) {
    await appendPushCampaignInSupabase(campaign);
  } else {
    const db = getDb();
    db.pushNotificationCampaigns = [
      campaign,
      ...(db.pushNotificationCampaigns || []),
    ].slice(0, 200);
    saveDb();
  }
}

export async function subscribeUserPushDevice(params: {
  userId: string;
  fcmToken: string;
  platform?: string;
  browser?: string;
}): Promise<{
  ok: boolean;
  device?: PushDevicePublicRecord;
  deduplicated?: boolean;
  error?: string;
}> {
  const token = String(params.fcmToken || '').trim();
  if (token.length < 20 || token.length > 4096 || /\s/.test(token)) {
    return { ok: false, error: 'رمز إشعارات الجهاز (FCM Token) غير صالح.' };
  }

  const now = new Date().toISOString();
  const platform = String(params.platform || 'web').trim().slice(0, 48) || 'web';
  const browser = String(params.browser || 'unknown').trim().slice(0, 64) || 'unknown';

  const record: StoredPushSubscriptionRecord = {
    id: crypto.randomUUID(),
    userId: params.userId,
    fcmToken: token,
    platform,
    browser,
    isActive: true,
    lastFailureReason: null,
    createdAt: now,
    updatedAt: now,
    lastSeenAt: now,
  };

  if (isSupabaseConfigured()) {
    const saved = await upsertPushSubscriptionInSupabase(record);
    if (!saved.ok) {
      return { ok: false, error: saved.error || 'تعذّر حفظ اشتراك الإشعارات.' };
    }
    return {
      ok: true,
      device: toPublicPushDevice(saved.subscription),
      deduplicated: saved.subscription.id !== record.id,
    };
  }

  const db = getDb();
  const list = Array.isArray(db.pushSubscriptions) ? [...db.pushSubscriptions] : [];
  const existingIdx = list.findIndex((item) => item.fcmToken === token);
  let deduplicated = false;
  let stored = record;

  if (existingIdx >= 0) {
    deduplicated = true;
    stored = {
      ...list[existingIdx],
      userId: params.userId,
      platform,
      browser,
      isActive: true,
      lastFailureReason: null,
      updatedAt: now,
      lastSeenAt: now,
    };
    list[existingIdx] = stored;
  } else {
    list.unshift(stored);
  }
  db.pushSubscriptions = list.slice(0, 5000);
  saveDb();

  return {
    ok: true,
    device: toPublicPushDevice(stored),
    deduplicated,
  };
}

export async function unsubscribeUserPushDevice(params: {
  userId: string;
  fcmToken?: string;
  subscriptionId?: string;
}): Promise<{ ok: boolean; deactivatedCount: number; error?: string }> {
  const token = params.fcmToken?.trim();
  const subscriptionId = params.subscriptionId?.trim();

  if (isSupabaseConfigured()) {
    const res = await updatePushSubscriptionsBatchInSupabase({
      userUnsubscribe: {
        userId: params.userId,
        fcmToken: token,
        subscriptionId,
      },
    });
    return { ok: res.ok, deactivatedCount: res.affected, error: res.error };
  }

  const db = getDb();
  const now = new Date().toISOString();
  let count = 0;
  db.pushSubscriptions = (db.pushSubscriptions || []).map((sub) => {
    if (sub.userId !== params.userId) return sub;
    if (subscriptionId && sub.id !== subscriptionId) return sub;
    if (token && sub.fcmToken !== token) return sub;
    if (sub.isActive) count += 1;
    return {
      ...sub,
      isActive: false,
      lastFailureReason: 'user_unsubscribed',
      updatedAt: now,
    };
  });
  saveDb();
  return { ok: true, deactivatedCount: count };
}

export async function listUserPushDevicesMasked(
  userId: string
): Promise<PushDevicePublicRecord[]> {
  const all = await loadAllSubscriptions();
  return all
    .filter((s) => s.userId === userId)
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .map(toPublicPushDevice);
}

export async function getAdminPushOverview(): Promise<PushOverviewResponse> {
  const [subs, history] = await Promise.all([
    loadAllSubscriptions(),
    loadAllCampaigns(50),
  ]);

  const activeDevices = subs.filter((s) => s.isActive);
  const inactiveDevices = subs.filter((s) => !s.isActive);
  const invalidTokensCount = inactiveDevices.filter(
    (s) => s.lastFailureReason && s.lastFailureReason !== 'user_unsubscribed'
  ).length;
  const uniqueUsers = new Set(activeDevices.map((s) => s.userId)).size;

  return {
    stats: {
      totalDevices: subs.length,
      uniqueUsers,
      activeDevices: activeDevices.length,
      inactiveDevices: inactiveDevices.length,
      invalidTokensCount,
      campaignsSent: history.length,
    },
    lastSent: history[0] || null,
    history,
    configStatus: {
      vapidConfigured: Boolean(getPublicVapidKey()),
      fcmServerConfigured: isFcmServerConfigured(),
      messagingProjectId: getFirebaseProjectId() || null,
    },
  };
}

function getFirebaseMessagingInstance() {
  const serviceAccount = parseServiceAccountFromEnv();
  const projectId = serviceAccount?.projectId || getFirebaseProjectId();
  if (!projectId) {
    throw new Error('Firebase projectId is not configured.');
  }
  const existing = getApps().find((a) => a.name === FIREBASE_MESSAGING_APP_NAME);
  if (existing) {
    return getMessaging(existing);
  }
  const app = serviceAccount
    ? initializeApp(
        { credential: cert(serviceAccount), projectId },
        FIREBASE_MESSAGING_APP_NAME
      )
    : initializeApp({ projectId }, FIREBASE_MESSAGING_APP_NAME);
  return getMessaging(app);
}

const defaultFcmDelivery: PushDeliveryFn = async ({
  tokens,
  title,
  body,
  imageUrl,
  clickUrl,
  campaignId,
  campaignKey,
}) => {
  const messaging = getFirebaseMessagingInstance();
  const safeClickUrl = clickUrl || '/';
  const res = await messaging.sendEachForMulticast({
    tokens,
    notification: {
      title,
      body,
      ...(imageUrl ? { imageUrl } : {}),
    },
    data: {
      title,
      body,
      clickUrl: safeClickUrl,
      campaignId,
      campaignKey,
      ...(imageUrl ? { imageUrl } : {}),
    },
    webpush: {
      headers: {
        Urgency: 'high',
      },
      notification: {
        title,
        body,
        icon: '/favicon.svg',
        tag: `krypton-ff-${campaignKey}`,
        ...(imageUrl ? { image: imageUrl } : {}),
      },
      fcmOptions: {
        link: safeClickUrl.startsWith('/') ? safeClickUrl : safeClickUrl,
      },
    },
  });

  return {
    responses: res.responses.map((r) => ({
      success: r.success,
      errorCode: r.error?.code,
      errorMessage: r.error?.message ? sanitizeProviderErrorText(r.error.message) : undefined,
    })),
  };
};

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  const size = Math.max(1, chunkSize);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function buildPushCampaignKey(input: {
  mode: 'broadcast' | 'test_device' | 'retry';
  title: string;
  body: string;
  clickUrl?: string | null;
}): string {
  const digest = crypto
    .createHash('sha256')
    .update(
      `${input.mode}|${input.title.trim().toLowerCase()}|${input.body.trim().toLowerCase()}|${
        (input.clickUrl || '/').trim().toLowerCase()
      }`
    )
    .digest('hex')
    .slice(0, 16);
  return digest;
}

export async function sendManualAdminPushBroadcast(params: {
  actorUserId: string;
  actorEmail: string;
  title: string;
  body: string;
  templateId?: PushTemplateId;
  imageUrl?: string | null;
  clickUrl?: string | null;
  mode?: 'broadcast' | 'test_device' | 'retry';
  targetSubscriptionIds?: string[];
  allowDuplicate?: boolean;
  deliveryFn?: PushDeliveryFn;
}): Promise<
  | { ok: true; status: 200; campaign: PushCampaignRecord; batchesSent: number }
  | { ok: false; status: number; error: string; missingSetup?: string[] }
> {
  const title = String(params.title || '').trim();
  const body = String(params.body || '').trim();
  if (title.length < 2 || title.length > 100) {
    return {
      ok: false,
      status: 400,
      error: 'يجب أن يتراوح عنوان الإشعار بين 2 و100 حرف.',
    };
  }
  if (body.length < 2 || body.length > 500) {
    return {
      ok: false,
      status: 400,
      error: 'يجب أن يتراوح نص الإشعار بين 2 و500 حرف.',
    };
  }

  const imageCheck = normalizeSafeImageUrl(params.imageUrl);
  if (!imageCheck.valid) {
    return { ok: false, status: 400, error: imageCheck.error || 'رابط الصورة غير صالح.' };
  }
  const clickCheck = normalizeSafeClickUrl(params.clickUrl);
  if (!clickCheck.valid) {
    return { ok: false, status: 400, error: clickCheck.error || 'رابط التوجيه غير صالح.' };
  }

  const mode = params.mode || 'broadcast';
  const templateId: PushTemplateId = params.templateId || 'custom_admin';

  if (!params.deliveryFn && !isFcmServerConfigured()) {
    return {
      ok: false,
      status: 503,
      error:
        'إرسال Web Push غير مهيأ على الخادم بعد: أضف FIREBASE_SERVICE_ACCOUNT_JSON في متغيرات بيئة الخادم (Vercel) مع تفعيل Cloud Messaging في Firebase.',
      missingSetup: ['FIREBASE_SERVICE_ACCOUNT_JSON'],
    };
  }

  const campaignKey = buildPushCampaignKey({
    mode,
    title,
    body,
    clickUrl: clickCheck.value,
  });

  if (mode === 'broadcast' && !params.allowDuplicate) {
    const recent = await loadAllCampaigns(15);
    const nowMs = Date.now();
    const duplicate = recent.find(
      (c) =>
        c.mode === 'broadcast' &&
        c.campaignKey === campaignKey &&
        nowMs - Date.parse(c.createdAt) < DUPLICATE_CAMPAIGN_WINDOW_MS
    );
    if (duplicate) {
      return {
        ok: false,
        status: 409,
        error:
          'تم إرسال إشعار مطابق لهذا المحتوى قبل لحظات. انتظر 30 ثانية أو غيّر النص لتفادي الإرسال المكرر للمستخدمين.',
      };
    }
  }

  const allSubs = await loadAllSubscriptions();
  const activeSubs = allSubs.filter((s) => s.isActive);

  let targets: StoredPushSubscriptionRecord[];
  if (Array.isArray(params.targetSubscriptionIds) && params.targetSubscriptionIds.length > 0) {
    const allowed = new Set(params.targetSubscriptionIds);
    targets = activeSubs.filter((s) => allowed.has(s.id));
  } else if (mode === 'test_device') {
    targets = activeSubs.filter((s) => s.userId === params.actorUserId);
  } else {
    targets = activeSubs;
  }

  if (targets.length === 0) {
    return {
      ok: false,
      status: 400,
      error:
        mode === 'test_device'
          ? 'لا يوجد جهاز نشط مسجّل لحساب المدير هذا. فعّل الإشعارات أولاً على هذا المتصفح.'
          : 'لا توجد أجهزة مشتركة نشطة حالياً لاستلام الإشعار.',
    };
  }

  const campaignId = crypto.randomUUID();
  const deliver = params.deliveryFn || defaultFcmDelivery;
  const batches = chunkArray(targets, FCM_MULTICAST_BATCH_SIZE);

  let successCount = 0;
  let failureCount = 0;
  const invalidToDeactivate: Array<{ fcmToken: string; reason: string }> = [];
  const touchTokens: string[] = [];
  const failedSubscriptionIds: string[] = [];
  const errorMessages = new Set<string>();

  for (const batch of batches) {
    const tokens = batch.map((b) => b.fcmToken);
    try {
      const batchResult = await deliver({
        tokens,
        title,
        body,
        imageUrl: imageCheck.value,
        clickUrl: clickCheck.value,
        campaignId,
        campaignKey,
      });

      batchResult.responses.forEach((resp, idx) => {
        const sub = batch[idx];
        if (!sub) return;
        if (resp.success) {
          successCount += 1;
          touchTokens.push(sub.fcmToken);
        } else {
          failureCount += 1;
          const code = String(resp.errorCode || '').trim();
          const msg = sanitizeProviderErrorText(
            resp.errorMessage || code || 'FCM delivery failure'
          );
          if (msg) errorMessages.add(msg);
          if (PERMANENT_INVALID_TOKEN_CODES.has(code)) {
            invalidToDeactivate.push({
              fcmToken: sub.fcmToken,
              reason: code,
            });
          } else {
            failedSubscriptionIds.push(sub.id);
          }
        }
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'FCM batch execution failed';
      const safeMsg = sanitizeProviderErrorText(rawMsg);
      errorMessages.add(safeMsg);
      for (const sub of batch) {
        failureCount += 1;
        failedSubscriptionIds.push(sub.id);
      }
    }
  }

  if (invalidToDeactivate.length > 0 || touchTokens.length > 0) {
    if (isSupabaseConfigured()) {
      await updatePushSubscriptionsBatchInSupabase({
        deactivateTokens: invalidToDeactivate,
        touchTokens,
      });
    } else {
      const db = getDb();
      const now = new Date().toISOString();
      const deactivateMap = new Map(
        invalidToDeactivate.map((d) => [d.fcmToken, d.reason])
      );
      const touchSet = new Set(touchTokens);
      db.pushSubscriptions = (db.pushSubscriptions || []).map((sub) => {
        const reason = deactivateMap.get(sub.fcmToken);
        if (reason) {
          return {
            ...sub,
            isActive: false,
            lastFailureReason: reason,
            updatedAt: now,
          };
        }
        if (touchSet.has(sub.fcmToken)) {
          return { ...sub, lastSeenAt: now, updatedAt: now };
        }
        return sub;
      });
      saveDb();
    }
  }

  const status: PushCampaignRecord['status'] =
    successCount === 0 && failureCount > 0
      ? 'failed'
      : failureCount > 0
      ? 'partial'
      : 'sent';

  const campaign: PushCampaignRecord = {
    id: campaignId,
    campaignKey,
    templateId,
    title,
    body,
    imageUrl: imageCheck.value,
    clickUrl: clickCheck.value,
    mode,
    sentByEmail: params.actorEmail,
    targetedCount: targets.length,
    successCount,
    failureCount,
    invalidatedCount: invalidToDeactivate.length,
    failedSubscriptionIds: failedSubscriptionIds.slice(0, 500),
    status,
    errorSummary:
      errorMessages.size > 0
        ? Array.from(errorMessages).slice(0, 3).join(' | ').slice(0, 300)
        : null,
    createdAt: new Date().toISOString(),
  };

  await persistCampaignRecord(campaign);

  return {
    ok: true,
    status: 200,
    campaign,
    batchesSent: batches.length,
  };
}

export async function retryFailedPushCampaign(params: {
  campaignId: string;
  actorUserId: string;
  actorEmail: string;
  deliveryFn?: PushDeliveryFn;
}) {
  const history = await loadAllCampaigns(50);
  const original = history.find((c) => c.id === params.campaignId);
  if (!original) {
    return { ok: false as const, status: 404, error: 'الحملة المطلوبة غير موجودة.' };
  }
  const failedIds = Array.isArray(original.failedSubscriptionIds)
    ? original.failedSubscriptionIds
    : [];
  if (failedIds.length === 0) {
    return {
      ok: false as const,
      status: 400,
      error: 'لا توجد أجهزة متبقية قابلة لإعادة المحاولة في هذه الحملة.',
    };
  }

  return sendManualAdminPushBroadcast({
    actorUserId: params.actorUserId,
    actorEmail: params.actorEmail,
    title: original.title,
    body: original.body,
    templateId: original.templateId,
    imageUrl: original.imageUrl,
    clickUrl: original.clickUrl,
    mode: 'retry',
    targetSubscriptionIds: failedIds,
    allowDuplicate: true,
    deliveryFn: params.deliveryFn,
  });
}

export async function cleanupInvalidPushSubscriptions(): Promise<{
  ok: boolean;
  removedCount: number;
  error?: string;
}> {
  if (isSupabaseConfigured()) {
    const res = await updatePushSubscriptionsBatchInSupabase({
      deleteInactive: true,
    });
    return { ok: res.ok, removedCount: res.affected, error: res.error };
  }

  const db = getDb();
  const before = (db.pushSubscriptions || []).length;
  db.pushSubscriptions = (db.pushSubscriptions || []).filter((s) => s.isActive);
  saveDb();
  return { ok: true, removedCount: before - db.pushSubscriptions.length };
}
