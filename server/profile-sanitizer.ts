const INTERNAL_PROFILE_METADATA_KEY = /(?:provider|source|diagnostic|fallback|confidence|matchedprovider|conflictsresolved|rawproviderresponse)/i;

/**
 * Remove lookup implementation details from public profile payloads.
 * Admin responses retain the complete diagnostic profile unchanged.
 */
export function sanitizeProfileForClient<T extends object>(
  profile: T | undefined,
  isAdmin: boolean
): T | undefined {
  if (!profile || isAdmin) return profile;

  const scrub = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(scrub);
    if (!value || typeof value !== 'object') return value;

    const output: Record<string, unknown> = {};
    for (const [key, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      if (INTERNAL_PROFILE_METADATA_KEY.test(key)) continue;
      output[key] = scrub(nestedValue);
    }
    return output;
  };

  return scrub(profile) as T;
}
