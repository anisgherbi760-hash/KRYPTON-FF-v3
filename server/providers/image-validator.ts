import { validateExternalHttpsUrlSyntax } from '../security.ts';

export type ImageProbeFn = (
  url: string,
  init?: RequestInit
) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null } }>;

interface ImageCacheEntry {
  valid: boolean;
  expiresAt: number;
}

const imageValidationCache = new Map<string, ImageCacheEntry>();
const inFlightImageProbes = new Map<string, Promise<string | undefined>>();
const VALID_CACHE_TTL_MS = 30 * 60 * 1000;
const INVALID_CACHE_TTL_MS = 5 * 60 * 1000;

const BROKEN_IMAGE_PATTERNS = [
  /^https?:\/\/(?:www\.)?gameskinbo\.com\/api\/banner\//i,
];

function setValidationCache(url: string, valid: boolean): void {
  const now = Date.now();
  if (imageValidationCache.size >= 1500) {
    for (const [k, entry] of imageValidationCache) {
      if (entry.expiresAt <= now) imageValidationCache.delete(k);
    }
    if (imageValidationCache.size >= 1500) {
      imageValidationCache.clear();
    }
  }
  imageValidationCache.set(url, {
    valid,
    expiresAt: now + (valid ? VALID_CACHE_TTL_MS : INVALID_CACHE_TTL_MS),
  });
}

export function clearImageValidationCache(): void {
  imageValidationCache.clear();
  inFlightImageProbes.clear();
}

export function isKnownBrokenImageUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  return BROKEN_IMAGE_PATTERNS.some((re) => re.test(trimmed));
}

export function isSafeDisplayImageUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || isKnownBrokenImageUrl(trimmed)) return false;
  if (trimmed.startsWith('/api/freefire/image?') || trimmed.startsWith('/assets/')) {
    return true;
  }
  return validateExternalHttpsUrlSyntax(trimmed).valid;
}

export async function verifyLiveImageUrl(
  rawUrl: string,
  options: {
    fetchImpl?: ImageProbeFn;
    timeoutMs?: number;
    skipLiveProbe?: boolean;
  } = {}
): Promise<string | undefined> {
  if (!isSafeDisplayImageUrl(rawUrl)) return undefined;
  const trimmed = rawUrl.trim();

  if (trimmed.startsWith('/')) {
    return trimmed;
  }

  if (options.skipLiveProbe) {
    return trimmed;
  }

  const cached = imageValidationCache.get(trimmed);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.valid ? trimmed : undefined;
  }

  const useSharedInFlight = !options.fetchImpl;
  if (useSharedInFlight) {
    const existing = inFlightImageProbes.get(trimmed);
    if (existing) return existing;
  }

  const probe = options.fetchImpl ?? globalThis.fetch;
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 2000, 300), 6000);

  const task = (async (): Promise<string | undefined> => {
    try {
      let res = await probe(trimmed, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.status === 405 || res.status === 501 || res.status === 403) {
        res = await probe(trimmed, {
          method: 'GET',
          headers: { Range: 'bytes=0-1023' },
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });
      }

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const isImage =
        res.ok &&
        (ct.startsWith('image/') ||
          ct === 'application/octet-stream' ||
          /\.(png|webp|jpg|jpeg|gif)(\?|$)/i.test(trimmed));

      setValidationCache(trimmed, isImage);
      return isImage ? trimmed : undefined;
    } catch {
      setValidationCache(trimmed, false);
      return undefined;
    } finally {
      if (useSharedInFlight) {
        inFlightImageProbes.delete(trimmed);
      }
    }
  })();

  if (useSharedInFlight) {
    inFlightImageProbes.set(trimmed, task);
  }
  return task;
}

export async function resolveFirstVerifiedImageUrl(
  candidates: string[],
  options: {
    fetchImpl?: ImageProbeFn;
    timeoutMs?: number;
    skipLiveProbe?: boolean;
  } = {}
): Promise<string | undefined> {
  const unique = Array.from(
    new Set(candidates.map((c) => c.trim()).filter((c) => isSafeDisplayImageUrl(c)))
  );
  if (unique.length === 0) return undefined;

  if (options.skipLiveProbe) {
    return unique[0];
  }

  // Probe in parallel and return the highest-priority valid URL
  const results = await Promise.all(
    unique.map((url) => verifyLiveImageUrl(url, options))
  );
  return results.find((url): url is string => Boolean(url));
}

export type FreeFireAssetKind =
  | 'avatar'
  | 'banner'
  | 'outfit'
  | 'bundle'
  | 'weapon'
  | 'vehicle'
  | 'emote'
  | 'pet'
  | 'badge'
  | 'pin'
  | 'character';

export function buildCandidateCdnUrlsForItemId(
  itemId: string | number,
  kind: FreeFireAssetKind
): string[] {
  const id = String(itemId || '').trim();
  if (!/^\d{4,12}$/.test(id)) return [];

  if (kind === 'avatar') {
    return [
      `https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/${id}.png`,
      `https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/icons/${id}.png`,
      `https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/${id}.webp`,
    ];
  }

  if (kind === 'banner') {
    return [
      `https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/BANNERS/${id}.png`,
      `https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/BANNERS/${id}.png`,
      `https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/${id}.webp`,
    ];
  }

  if (kind === 'weapon' || kind === 'vehicle' || kind === 'emote' || kind === 'bundle' || kind === 'outfit') {
    return [
      `https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/${id}.webp`,
      `https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/icons/${id}.png`,
      `https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/${id}.png`,
    ];
  }

  return [
    `https://cdn.jsdelivr.net/gh/AfnanTawsif/ff-catalog@main/Item-icons/${id}.webp`,
    `https://cdn.jsdelivr.net/gh/90xExe/FreeFireAllIconBy90x@main/icons/${id}.png`,
    `https://cdn.jsdelivr.net/gh/TSun-FreeFire/TSun-FF-Avatar-And-Banners@main/icons/${id}.png`,
  ];
}

export async function resolveVerifiedItemIconUrl(
  itemId: string | number,
  kind: FreeFireAssetKind,
  options: {
    preferredUrl?: string;
    fetchImpl?: ImageProbeFn;
    timeoutMs?: number;
    skipLiveProbe?: boolean;
  } = {}
): Promise<string | undefined> {
  const candidates: string[] = [];
  if (options.preferredUrl && isSafeDisplayImageUrl(options.preferredUrl)) {
    candidates.push(options.preferredUrl);
  }
  candidates.push(...buildCandidateCdnUrlsForItemId(itemId, kind));
  return resolveFirstVerifiedImageUrl(candidates, options);
}
