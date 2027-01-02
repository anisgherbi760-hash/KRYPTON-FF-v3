import type { ApiRegionCode, FreeFireAccountProfile } from '../../src/types/krypton.ts';
import type { ImageProbeFn } from './image-validator.ts';
import type { FetchLike } from './nftoken-provider.ts';
import { getLookupEngineMetrics } from './intelligent-engine.ts';
import {
  adminTestAccountLookup,
  aggregateLookupFreeFireAccount,
  clearProviderCache,
  fetchActiveProviderImage,
  lookupFreeFireAccount,
  type ProviderDraftOverrides,
} from '../freefire.ts';

export interface UnifiedLookupOptions {
  fetchImpl?: FetchLike;
  imageProbeImpl?: ImageProbeFn;
  skipImageLiveProbe?: boolean;
  onProgress?: (
    stage:
      | 'initializing'
      | 'connecting'
      | 'fetching'
      | 'aggregating'
      | 'validating'
      | 'processing'
  ) => void;
  onPartialResult?: (event: {
    profile: FreeFireAccountProfile;
    isInitial: boolean;
    confidenceScore: number;
    confidenceLevel: 'high' | 'medium' | 'low';
  }) => void;
  timeoutMs?: number;
  windowTimeoutMs?: number;
  retryCount?: number;
  bypassCache?: boolean;
  useCache?: boolean;
  requestPath?: string;
}

export interface UnifiedAggregateOptions {
  fetchImpl?: FetchLike;
  bypassCache?: boolean;
  timeoutMs?: number;
  retryCount?: number;
}

export interface UnifiedTargetedTestParams {
  providerId?: string;
  uid: string;
  region: ApiRegionCode;
  draft?: ProviderDraftOverrides;
  fetchImpl?: FetchLike;
}

/**
 * UnifiedFreeFireLookupService
 *
 * Single authoritative entry point for EVERY Free Fire lookup operation across:
 * - Public UI lookup (`POST /api/freefire/check-account`)
 * - Legacy GET endpoint (`GET /api/info`)
 * - Developer REST API (`GET /api/v1/freefire/account`)
 * - Admin aggregation & single-provider testing (`aggregate-test`, `test-account`)
 * - Active provider avatar/banner image proxy (`GET /api/freefire/image`)
 *
 * No route or backend controller may bypass this service to call provider adapters directly.
 */
export class UnifiedFreeFireLookupService {
  lookupAccount(
    uid: string,
    region: ApiRegionCode,
    options: UnifiedLookupOptions = {}
  ) {
    return lookupFreeFireAccount(uid, region, options);
  }

  aggregateLookup(
    uid: string,
    region: ApiRegionCode,
    options: UnifiedAggregateOptions = {}
  ) {
    return aggregateLookupFreeFireAccount(uid, region, options);
  }

  testTargetedAccount(params: UnifiedTargetedTestParams) {
    return adminTestAccountLookup(params);
  }

  fetchImage(params: { kind?: 'avatar' | 'banner'; uid?: string; region?: string }) {
    return fetchActiveProviderImage(params);
  }

  clearCache(providerId?: string) {
    clearProviderCache(providerId);
  }

  getRuntimeMetrics() {
    return getLookupEngineMetrics();
  }
}

export const unifiedFreeFireLookupService = new UnifiedFreeFireLookupService();
