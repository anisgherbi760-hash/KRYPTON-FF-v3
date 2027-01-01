const FAILED_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 600;

const failedImageUrls = new Map<string, number>();

export function isImageUrlFailed(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  if (!clean) return false;
  const exp = failedImageUrls.get(clean);
  if (!exp) return false;
  if (exp <= Date.now()) {
    failedImageUrls.delete(clean);
    return false;
  }
  return true;
}

export function markImageUrlFailed(url?: string | null): void {
  if (!url || typeof url !== 'string') return;
  const clean = url.trim();
  if (!clean) return;
  const now = Date.now();
  if (failedImageUrls.size >= MAX_ENTRIES) {
    for (const [k, exp] of failedImageUrls) {
      if (exp <= now) failedImageUrls.delete(k);
    }
    if (failedImageUrls.size >= MAX_ENTRIES) {
      const firstKey = failedImageUrls.keys().next().value;
      if (firstKey) failedImageUrls.delete(firstKey);
    }
  }
  failedImageUrls.set(clean, now + FAILED_TTL_MS);
}

export function clearFailedImageCache(): void {
  failedImageUrls.clear();
}
