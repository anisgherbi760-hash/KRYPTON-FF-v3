import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUrl } from './api.ts';
import type { SupportedLanguage } from './i18n.ts';

export type ConnectivityStatus = 'online' | 'offline';
export type ServiceKey = 'freefire' | 'pubg' | 'likes' | 'complaints' | 'ai' | 'dna' | 'wallets';

const HEALTH_CACHE_OK_MS = 10_000;
const HEALTH_TIMEOUT_MS = 4_000;
const OFFLINE_RETRY_INTERVAL_MS = 10_000;

let lastKnownStatus: ConnectivityStatus = 'online';
let lastOkAt = 0;
let inFlightProbe: Promise<boolean> | null = null;
const listeners = new Set<(status: ConnectivityStatus) => void>();

function notifyListeners(next: ConnectivityStatus): void {
  if (lastKnownStatus === next) return;
  lastKnownStatus = next;
  listeners.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // ignore subscriber errors
    }
  });
}

/**
 * Verifies real reachability to the platform backend via /api/health.
 * Never trusts navigator.onLine alone, because browsers, iframes, and VPNs
 * frequently report false offline states even when internet IS available.
 */
export async function probeServerReachability(options?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return true;
  }

  const now = Date.now();
  if (!options?.force && lastKnownStatus === 'online' && now - lastOkAt < HEALTH_CACHE_OK_MS) {
    return true;
  }

  if (inFlightProbe) {
    return inFlightProbe;
  }

  inFlightProbe = (async () => {
    const controller =
      typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = window.setTimeout(() => {
      controller?.abort();
    }, options?.timeoutMs ?? HEALTH_TIMEOUT_MS);

    try {
      const res = await fetch(apiUrl('/api/health'), {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller?.signal,
      });
      // Any valid HTTP response from the origin (even 429/503) proves internet + server are reachable.
      const reachable = res.status > 0 && res.status < 600;
      if (reachable) {
        lastOkAt = Date.now();
        notifyListeners('online');
      } else {
        notifyListeners('offline');
      }
      return reachable;
    } catch {
      notifyListeners('offline');
      return false;
    } finally {
      window.clearTimeout(timeoutId);
      inFlightProbe = null;
    }
  })();

  return inFlightProbe;
}

export function markServerOnline(): void {
  lastOkAt = Date.now();
  notifyListeners('online');
}

export function getLastKnownOnlineStatus(): boolean {
  return lastKnownStatus === 'online';
}

export function useServerConnectivity(): {
  isOnline: boolean;
  status: ConnectivityStatus;
  checkNow: () => Promise<boolean>;
} {
  const [status, setStatus] = useState<ConnectivityStatus>(lastKnownStatus);
  const retryTimerRef = useRef<number | null>(null);

  const checkNow = useCallback(async () => {
    const ok = await probeServerReachability({ force: true });
    setStatus(ok ? 'online' : 'offline');
    return ok;
  }, []);

  useEffect(() => {
    const listener = (next: ConnectivityStatus) => setStatus(next);
    listeners.add(listener);

    // Confirm real connectivity on mount without assuming navigator.onLine is accurate
    void probeServerReachability();

    const handleOnline = () => {
      void probeServerReachability({ force: true });
    };
    const handleOfflineEvent = () => {
      // Do NOT immediately flip to offline — confirm with a real /api/health probe
      window.setTimeout(() => {
        void probeServerReachability({ force: true });
      }, 300);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void probeServerReachability({ force: lastKnownStatus === 'offline' });
      }
    };
    const handleFocus = () => {
      if (lastKnownStatus === 'offline') {
        void probeServerReachability({ force: true });
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOfflineEvent);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      listeners.delete(listener);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOfflineEvent);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Automatically retry only while confirmed offline so recovery happens seamlessly
  useEffect(() => {
    if (status !== 'offline') {
      if (retryTimerRef.current !== null) {
        window.clearInterval(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      return;
    }

    retryTimerRef.current = window.setInterval(() => {
      void probeServerReachability({ force: true });
    }, OFFLINE_RETRY_INTERVAL_MS);

    return () => {
      if (retryTimerRef.current !== null) {
        window.clearInterval(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [status]);

  return {
    isOnline: status === 'online',
    status,
    checkNow,
  };
}

const SERVICE_NAMES: Record<ServiceKey, Record<SupportedLanguage, string>> = {
  freefire: {
    ar: 'خدمة فحص حسابات Free Fire',
    en: 'Free Fire checker service',
    fr: 'Le service de vérification Free Fire',
  },
  pubg: {
    ar: 'خدمة فحص حسابات PUBG Mobile',
    en: 'PUBG Mobile checker service',
    fr: 'Le service de vérification PUBG Mobile',
  },
  likes: {
    ar: 'خدمة زيادة إعجابات Free Fire',
    en: 'Free Fire Likes service',
    fr: 'Le service de Likes Free Fire',
  },
  complaints: {
    ar: 'خدمة الشكاوى والدعم الفني',
    en: 'Support & Complaints service',
    fr: 'Le service de support',
  },
  ai: {
    ar: 'خدمة KRYPTON AI المباشرة',
    en: 'KRYPTON AI live service',
    fr: 'Le service en direct KRYPTON AI',
  },
  dna: {
    ar: 'خدمة بطاقات KRYPTON DNA',
    en: 'KRYPTON DNA Card service',
    fr: 'Le service de carte KRYPTON DNA',
  },
  wallets: {
    ar: 'خدمة المحافظ وسجل النقاط',
    en: 'Wallets & Points service',
    fr: 'Le service Portefeuilles & Points',
  },
};

export function getServiceUnavailableMessage(
  service: ServiceKey,
  lang: SupportedLanguage
): string {
  const name = SERVICE_NAMES[service][lang] || SERVICE_NAMES[service].ar;
  if (lang === 'fr') {
    return `${name} est temporairement indisponible. Votre connexion internet fonctionne et le reste du site reste accessible.`;
  }
  if (lang === 'en') {
    return `${name} is temporarily unavailable. Your internet is connected and the rest of the site remains available.`;
  }
  return `${name} غير متاحة مؤقتاً. اتصالك بالإنترنت يعمل بشكل طبيعي وباقي خدمات الموقع متوفرة.`;
}

export function getNetworkOfflineMessage(
  service: ServiceKey,
  lang: SupportedLanguage
): string {
  const name = SERVICE_NAMES[service][lang] || SERVICE_NAMES[service].ar;
  if (lang === 'fr') {
    return `Connexion internet interrompue. ${name} reprendra automatiquement dès le retour du réseau.`;
  }
  if (lang === 'en') {
    return `Internet connection is unreachable. ${name} will resume automatically once your connection returns.`;
  }
  return `يبدو أن الاتصال بالإنترنت منقطع حالياً. ستعود ${name} للعمل تلقائياً فور عودة الاتصال.`;
}
