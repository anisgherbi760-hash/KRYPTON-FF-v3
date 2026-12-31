import type { PublicAppConfig } from '../types/krypton.ts';

export function isFeatureActive(
  publicConfig: PublicAppConfig | null | undefined,
  featureId: string
): boolean {
  if (!publicConfig) return true;
  const flag = publicConfig.featureFlags?.[featureId];
  if (flag) {
    if (flag.enabled === false) return false;
    if (flag.status && flag.status !== 'active') return false;
  }
  if (featureId === 'freefire_ui' && publicConfig.freeFireEnabled === false) return false;
  if (featureId === 'pubg_ui' && publicConfig.pubgEnabled === false) return false;
  if (featureId === 'dna_card' && publicConfig.dnaEnabled === false) return false;
  if (featureId === 'ai_assistant' && publicConfig.aiEnabled === false) return false;
  if (featureId === 'complaints' && publicConfig.complaintsEnabled === false) return false;
  return true;
}

export function isFeatureVisibleToUser(
  publicConfig: PublicAppConfig | null | undefined,
  featureId: string,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  return isFeatureActive(publicConfig, featureId);
}
