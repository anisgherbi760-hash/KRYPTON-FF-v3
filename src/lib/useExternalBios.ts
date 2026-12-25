import { useCallback, useEffect, useRef, useState } from 'react';
import { FEATURED_FREE_FIRE_BIOS } from './freeFireBiosPack.ts';
import type { BioLibraryItem, ExternalBioSourceInfo } from './kryptonStudioData.ts';

export interface ExternalBiosState {
  items: BioLibraryItem[];
  sources: ExternalBioSourceInfo[];
  fetchedAt: string | null;
  cached: boolean;
  stale: boolean;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: (force?: boolean) => Promise<void>;
}

interface ApiBiosResponse {
  items?: BioLibraryItem[];
  sources?: ExternalBioSourceInfo[];
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
  error?: string;
}

function mergeWithFeatured(remoteItems: BioLibraryItem[]): BioLibraryItem[] {
  const seen = new Set<string>();
  const merged: BioLibraryItem[] = [];
  for (const item of [...FEATURED_FREE_FIRE_BIOS, ...remoteItems]) {
    const key = (item.colorCode || item.text).trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

export function useExternalBios(): ExternalBiosState {
  const [items, setItems] = useState<BioLibraryItem[]>(() => FEATURED_FREE_FIRE_BIOS);
  const [sources, setSources] = useState<ExternalBioSourceInfo[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const [stale, setStale] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async (force = false) => {
    if (force) {
      setRefreshing(true);
    }
    setError(null);

    try {
      const url = force ? '/api/studio/bios?refresh=1' : '/api/studio/bios';
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      const data = (await response.json()) as ApiBiosResponse;
      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }

      if (!mountedRef.current) return;
      const remote = Array.isArray(data.items) ? data.items : [];
      setItems(mergeWithFeatured(remote));
      setSources(Array.isArray(data.sources) ? data.sources : []);
      setFetchedAt(typeof data.fetchedAt === 'string' ? data.fetchedAt : null);
      setCached(Boolean(data.cached));
      setStale(Boolean(data.stale));
    } catch (err) {
      if (!mountedRef.current) return;
      setItems((prev) => (prev.length > 0 ? prev : FEATURED_FREE_FIRE_BIOS));
      setError(err instanceof Error ? err.message : 'fetch_failed');
    } finally {
      if (!mountedRef.current) return;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return {
    items,
    sources,
    fetchedAt,
    cached,
    stale,
    loading,
    refreshing,
    error,
    refresh: load,
  };
}
