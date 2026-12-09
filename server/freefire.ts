import type {
  FreeFireAccountProfile,
  ServerRegion,
} from '../src/types/krypton.ts';
import {
  clearProviderCache,
  fetchGexImage,
  lookupFreeFireAccountWithConfig,
  testProviderConnection,
  validateProviderBaseUrl,
} from './providers/gex-provider.ts';
import { getEnvProviderConfig } from './store.ts';

export { clearProviderCache, validateProviderBaseUrl };

export function isFreeFireApiConfigured(): boolean {
  const cfg = getEnvProviderConfig();
  if (!cfg.enabled || !cfg.baseUrl) return false;
  const check = validateProviderBaseUrl(cfg.baseUrl, {
    allowTemplate: cfg.providerType === 'custom',
  });
  return check.valid;
}

export async function lookupFreeFireAccount(
  uid: string,
  region: ServerRegion
): Promise<
  | { ok: true; profile: FreeFireAccountProfile }
  | { ok: false; status: number; error: string }
> {
  if (!isFreeFireApiConfigured()) {
    return {
      ok: false,
      status: 503,
      error:
        'خدمة فحص Free Fire غير مفعّلة حاليًا على الخادم · Free Fire UID API provider is currently unavailable or not configured · Le service de vérification UID Free Fire est actuellement indisponible.',
    };
  }
  const cfg = getEnvProviderConfig();
  return lookupFreeFireAccountWithConfig(uid, region, cfg);
}

export async function fetchActiveProviderImage(params: {
  kind?: 'avatar' | 'banner';
  uid?: string;
  itemID?: string;
}) {
  if (!isFreeFireApiConfigured()) {
    return {
      ok: false as const,
      status: 503,
      error:
        'خدمة صور Free Fire غير مفعّلة حاليًا · Free Fire image provider is not configured · Service image Free Fire non configuré.',
    };
  }
  const cfg = getEnvProviderConfig();
  return fetchGexImage(cfg, params);
}

export async function testActiveProviderConnection() {
  if (!isFreeFireApiConfigured()) {
    return {
      ok: false,
      status: 'error' as const,
      message:
        'خدمة الفحص غير مفعّلة حاليًا. اضبط متغير البيئة FREE_FIRE_API_URL · Configure FREE_FIRE_API_URL on the server.',
      capabilities: [],
      latencyMs: 0,
    };
  }
  const cfg = getEnvProviderConfig();
  return testProviderConnection(cfg);
}
