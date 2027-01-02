import { describe, expect, it } from 'vitest';
import { sanitizeProfileForClient } from '../server/profile-sanitizer.ts';

describe('sanitizeProfileForClient', () => {
  it('removes source and provider metadata recursively from public profiles', () => {
    const profile = {
      uid: '12345678',
      nickname: 'KryptonPlayer',
      dataSource: 'live-api',
      providerName: 'Private Provider',
      fieldSources: { nickname: 'private-provider' },
      providerDiagnostics: { attempts: [{ providerId: 'private-id' }] },
      equippedItems: [{ id: 'skin-1', name: 'Skin', source: 'private-provider' }],
      extraFields: {
        title: 'Hero',
        nested: [{ sourceName: 'private-provider', value: 'kept' }],
      },
    };

    const sanitized = sanitizeProfileForClient(profile, false);

    expect(sanitized).toEqual({
      uid: '12345678',
      nickname: 'KryptonPlayer',
      equippedItems: [{ id: 'skin-1', name: 'Skin' }],
      extraFields: {
        title: 'Hero',
        nested: [{ value: 'kept' }],
      },
    });
    expect(JSON.stringify(sanitized)).not.toMatch(/private provider|private-provider|private-id/i);
    expect(profile.providerName).toBe('Private Provider');
  });

  it('preserves full diagnostic metadata for administrators', () => {
    const profile = {
      nickname: 'KryptonPlayer',
      providerName: 'Private Provider',
      fieldSources: { nickname: 'private-provider' },
    };

    expect(sanitizeProfileForClient(profile, true)).toBe(profile);
  });

  it('returns undefined for a missing profile', () => {
    expect(sanitizeProfileForClient(undefined, false)).toBeUndefined();
  });
});
