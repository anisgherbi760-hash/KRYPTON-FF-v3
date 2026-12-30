/* KRYPTON FF Dedicated Web Push Service Worker (Isolated Push Scope)
 * Handles background & closed-app FCM push notifications safely without conflicting
 * with KRYPTON FF's offline shell worker (/sw.js).
 */

const SEEN_CAMPAIGNS = new Map();
const DEDUP_TTL_MS = 120000;

function cleanupSeenCampaigns() {
  const now = Date.now();
  for (const [key, expiresAt] of SEEN_CAMPAIGNS.entries()) {
    if (expiresAt <= now) {
      SEEN_CAMPAIGNS.delete(key);
    }
  }
}

function resolveSafeTargetUrl(rawUrl) {
  const fallback = '/';
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//')) return fallback;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.protocol === 'https:' || parsed.origin === self.location.origin) {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json() || {};
  } catch {
    const text = event.data.text ? event.data.text() : '';
    payload = { notification: { title: 'KRYPTON FF', body: text || 'إشعار جديد' } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = String(notif.title || data.title || 'KRYPTON FF').slice(0, 120);
  const body = String(notif.body || data.body || '').slice(0, 500);
  const image =
    typeof (notif.image || data.imageUrl) === 'string' &&
    String(notif.image || data.imageUrl).startsWith('https://')
      ? String(notif.image || data.imageUrl)
      : undefined;
  const clickUrl = resolveSafeTargetUrl(
    data.clickUrl || payload.fcmOptions?.link || notif.click_action || '/'
  );
  const campaignId = String(data.campaignId || '');
  const dedupTag = String(
    notif.tag ||
      (data.campaignKey ? `krypton-ff-${data.campaignKey}` : '') ||
      (campaignId ? `krypton-ff-${campaignId}` : 'krypton-ff-admin')
  );

  cleanupSeenCampaigns();
  const dedupKey = campaignId || dedupTag;
  if (campaignId && SEEN_CAMPAIGNS.has(dedupKey)) {
    return;
  }
  if (campaignId) {
    SEEN_CAMPAIGNS.set(dedupKey, Date.now() + DEDUP_TTL_MS);
  }

  const options = {
    body,
    icon: notif.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: dedupTag,
    renotify: false,
    requireInteraction: false,
    data: {
      clickUrl,
      campaignId,
    },
  };

  if (image) {
    options.image = image;
  }

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = resolveSafeTargetUrl(event.notification?.data?.clickUrl || '/');
  const fullTargetUrl = new URL(targetUrl, self.location.origin).toString();

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            return client.focus().then(() => {
              if ('navigate' in client && typeof client.navigate === 'function') {
                return client.navigate(fullTargetUrl).catch(() => client);
              }
              return client;
            });
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      })
  );
});
