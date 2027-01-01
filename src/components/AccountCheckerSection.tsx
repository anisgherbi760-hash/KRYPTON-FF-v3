import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Globe,
  Heart,
  History,
  Loader2,
  Search,
  Server,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, getStoredAuthToken, readJsonSafe } from '../lib/api.ts';
import { formatAlgiersShortHistory } from '../lib/dateTime.ts';
import { isImageUrlFailed, markImageUrlFailed } from '../lib/imageCache.ts';
import { isFeatureVisibleToUser } from '../lib/featureFlags.ts';
import {
  streamAccountCheck,
  streamFreeFireLikesOrder,
  type CheckProgressState,
} from '../lib/checkStream.ts';
import {
  getNetworkOfflineMessage,
  getServiceUnavailableMessage,
  markServerOnline,
  probeServerReachability,
} from '../lib/connectivity.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  FREEFIRE_SUPPORTED_REGIONS,
  type AccountCheckLog,
  type AiClientContext,
  type ApiRegionCode,
  type AuthUser,
  type CheckerRegion,
  type FreeFireAccountProfile,
  type FreeFireLikesCount,
  type FreeFireLikesOrderResult,
  type PublicAppConfig,
} from '../types/krypton.ts';
import { AccountCheckProgressBar } from './AccountCheckProgressBar.tsx';
import { AccountComparisonModal, type CompareSlot } from './AccountComparisonModal.tsx';
import { AccountResultsDashboard } from './AccountResultsDashboard.tsx';
import { CompareCard } from './CompareCard.tsx';
import { LikesCard } from './LikesCard.tsx';

interface AccountCheckerSectionProps {
  initialUid?: string;
  apiConfigured: boolean;
  publicConfig?: PublicAppConfig | null;
  currentUser?: AuthUser | null;
  dnaEnabled?: boolean;
  onOpenDnaCard?: (profile: FreeFireAccountProfile) => void;
  onRequireAuth?: (mode: 'login' | 'register', notice?: string) => void;
  onOpenLikesPage?: () => void;
  onFeatureDisabled?: (info: { title?: string; message?: string; featureLabel?: string }) => void;
  onDiagnosticChange?: (ctx: Partial<AiClientContext>) => void;
}

const REGION_LABELS: Record<ApiRegionCode, string> = {
  AUTO: 'AUTO — All Active Regions (Auto-Detect)',
  IND: 'IND — India',
  BD: 'BD — Bangladesh',
  ME: 'ME — Middle East',
  EU: 'EU — Europe',
  BR: 'BR — Brazil',
  SG: 'SG — Singapore',
  ID: 'ID — Indonesia',
  TH: 'TH — Thailand',
};

interface RegionMeta {
  flag: string;
  nameEn: string;
  nameAr: string;
  nameFr: string;
  descEn: string;
  descAr: string;
  descFr: string;
}

const REGION_META: Record<ApiRegionCode, RegionMeta> = {
  AUTO: {
    flag: 'AUTO',
    nameEn: 'Auto-Detect',
    nameAr: 'كشف تلقائي',
    nameFr: 'Détection auto',
    descEn: 'All active servers',
    descAr: 'جميع السيرفرات النشطة',
    descFr: 'Tous les serveurs actifs',
  },
  IND: {
    flag: '🇮🇳',
    nameEn: 'India',
    nameAr: 'الهند',
    nameFr: 'Inde',
    descEn: 'India server',
    descAr: 'سيرفر الهند',
    descFr: 'Serveur Inde',
  },
  BD: {
    flag: '🇧🇩',
    nameEn: 'Bangladesh',
    nameAr: 'بنغلاديش',
    nameFr: 'Bangladesh',
    descEn: 'Bangladesh server',
    descAr: 'سيرفر بنغلاديش',
    descFr: 'Serveur Bangladesh',
  },
  ME: {
    flag: '🌍',
    nameEn: 'Middle East',
    nameAr: 'الشرق الأوسط',
    nameFr: 'Moyen-Orient',
    descEn: 'MENA server',
    descAr: 'سيرفر الشرق الأوسط',
    descFr: 'Serveur MENA',
  },
  EU: {
    flag: '🇪🇺',
    nameEn: 'Europe',
    nameAr: 'أوروبا',
    nameFr: 'Europe',
    descEn: 'Europe server',
    descAr: 'سيرفر أوروبا',
    descFr: 'Serveur Europe',
  },
  BR: {
    flag: '🇧🇷',
    nameEn: 'Brazil',
    nameAr: 'البرازيل',
    nameFr: 'Brésil',
    descEn: 'Brazil server',
    descAr: 'سيرفر البرازيل',
    descFr: 'Serveur Brésil',
  },
  SG: {
    flag: '🇸🇬',
    nameEn: 'Singapore',
    nameAr: 'سنغافورة',
    nameFr: 'Singapour',
    descEn: 'Singapore server',
    descAr: 'سيرفر سنغافورة',
    descFr: 'Serveur Singapour',
  },
  ID: {
    flag: '🇮🇩',
    nameEn: 'Indonesia',
    nameAr: 'إندونيسيا',
    nameFr: 'Indonésie',
    descEn: 'Indonesia server',
    descAr: 'سيرفر إندونيسيا',
    descFr: 'Serveur Indonésie',
  },
  TH: {
    flag: '🇹🇭',
    nameEn: 'Thailand',
    nameAr: 'تايلاند',
    nameFr: 'Thaïlande',
    descEn: 'Thailand server',
    descAr: 'سيرفر تايلاند',
    descFr: 'Serveur Thaïlande',
  },
};

const LIKES_PACKAGES: Array<{
  count: FreeFireLikesCount;
  arDesc: string;
  enDesc: string;
  frDesc: string;
}> = [
  { count: 25, arDesc: 'دفعة سريعة', enDesc: 'Quick Pack', frDesc: 'Pack Rapide' },
  { count: 50, arDesc: 'الأكثر طلباً', enDesc: 'Popular Pack', frDesc: 'Populaire' },
  { count: 100, arDesc: 'أقصى دفعة', enDesc: 'Max Pack', frDesc: 'Pack Max' },
];

const CHECK_HISTORY_MAX_ITEMS = 20;

function getCheckHistoryStorageKey(userId?: string | null): string {
  return `krypton_ff_check_history_v1_${userId ? userId : 'guest'}`;
}

function readLocalCheckHistory(userId?: string | null): AccountCheckLog[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getCheckHistoryStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AccountCheckLog =>
          Boolean(item) &&
          typeof item.uid === 'string' &&
          /^\d{6,12}$/.test(item.uid) &&
          typeof item.checkedAt === 'string'
      )
      .slice(0, CHECK_HISTORY_MAX_ITEMS);
  } catch {
    return [];
  }
}

function writeLocalCheckHistory(
  userId: string | null | undefined,
  entries: AccountCheckLog[]
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getCheckHistoryStorageKey(userId),
      JSON.stringify(entries.slice(0, CHECK_HISTORY_MAX_ITEMS))
    );
  } catch {
    // ignore quota errors
  }
}

function mergeCheckHistory(
  primary: AccountCheckLog[],
  secondary: AccountCheckLog[]
): AccountCheckLog[] {
  const byUid = new Map<string, AccountCheckLog>();
  const ordered = [...primary, ...secondary].sort(
    (a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime()
  );
  for (const item of ordered) {
    if (!item || !/^\d{6,12}$/.test(item.uid)) continue;
    const existing = byUid.get(item.uid);
    if (!existing) {
      byUid.set(item.uid, item);
      continue;
    }
    // Prefer a successful lookup over a failed lookup for the same UID
    if (existing.success === false && item.success !== false) {
      byUid.set(item.uid, item);
    }
  }
  return Array.from(byUid.values()).slice(0, CHECK_HISTORY_MAX_ITEMS);
}

export function AccountCheckerSection({
  initialUid,
  apiConfigured,
  publicConfig,
  currentUser,
  dnaEnabled = true,
  onOpenDnaCard,
  onRequireAuth,
  onOpenLikesPage,
  onFeatureDisabled,
  onDiagnosticChange,
}: AccountCheckerSectionProps) {
  const { lang } = useI18n();
  const activeRegions = useMemo<ApiRegionCode[]>(() => {
    if (publicConfig?.activeCheckerRegions && publicConfig.activeCheckerRegions.length > 0) {
      return publicConfig.activeCheckerRegions;
    }
    return FREEFIRE_SUPPORTED_REGIONS.map((r) => r.code);
  }, [publicConfig?.activeCheckerRegions]);
  const likesSupportedRegions = useMemo<ApiRegionCode[]>(() => {
    if (publicConfig?.likesSupportedRegions && publicConfig.likesSupportedRegions.length > 0) {
      return publicConfig.likesSupportedRegions;
    }
    return ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];
  }, [publicConfig?.likesSupportedRegions]);
  const likesSupportedCounts = useMemo<FreeFireLikesCount[]>(() => {
    if (publicConfig?.likesSupportedCounts && publicConfig.likesSupportedCounts.length > 0) {
      return publicConfig.likesSupportedCounts;
    }
    return [25, 50, 100];
  }, [publicConfig?.likesSupportedCounts]);

  const isAdmin = currentUser?.role === 'admin';
  const activeProviderLabel = isAdmin && publicConfig?.activeProviderName
    ? publicConfig.activeProviderName
    : null;
  const authRequiredMessage =
    lang === 'en'
      ? 'You must sign in first to use the account checker service.'
      : lang === 'fr'
      ? 'Vous devez vous connecter pour utiliser le service de vérification de compte.'
      : 'يجب تسجيل الدخول أولاً لاستخدام خدمة فحص الحسابات.';
  const sectionDisabled = publicConfig?.freeFireEnabled === false;

  const [uid, setUid] = useState(initialUid || '');
  const [region, setRegion] = useState<ApiRegionCode>(activeRegions[0] || 'AUTO');
  const [loading, setLoading] = useState(false);
  const [cooldownRemaining, setCooldownRemaining] = useState<number>(0);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = setInterval(() => {
      setCooldownRemaining((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownRemaining]);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<FreeFireAccountProfile | null>(null);
  const [comparisonModalOpen, setComparisonModalOpen] = useState(false);
  const [compareSlots, setCompareSlots] = useState<CompareSlot[]>([
    { id: '1', uid: '', region: 'AUTO', loading: false, profile: null, error: null, bannerFailed: false },
    { id: '2', uid: '', region: 'AUTO', loading: false, profile: null, error: null, bannerFailed: false },
  ]);
  const [hasCompared, setHasCompared] = useState(false);

  const handleUpdateSlot = (id: string, patch: Partial<{ uid: string; region: ApiRegionCode; loading: boolean; profile: FreeFireAccountProfile | null; error: string | null; bannerFailed: boolean }>) => {
    setCompareSlots((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleAddSlot = () => {
    if (compareSlots.length >= 4) return;
    setCompareSlots((prev) => [
      ...prev,
      { id: String(Date.now()), uid: '', region: activeRegions[0] || 'AUTO', loading: false, profile: null, error: null, bannerFailed: false },
    ]);
  };

  const handleRemoveSlot = (id: string) => {
    if (compareSlots.length <= 2) return;
    setCompareSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleResetCompare = () => {
    setCompareSlots([
      { id: '1', uid: '', region: activeRegions[0] || 'AUTO', loading: false, profile: null, error: null, bannerFailed: false },
      { id: '2', uid: '', region: activeRegions[0] || 'AUTO', loading: false, profile: null, error: null, bannerFailed: false },
    ]);
    setHasCompared(false);
  };

  const handleRetrySlot = async (slotId: string) => {
    const slot = compareSlots.find((s) => s.id === slotId);
    if (!slot || !slot.uid) return;
    handleUpdateSlot(slotId, { loading: true, error: null });
    try {
      const token = getStoredAuthToken();
      const res = await fetch(apiUrl('/api/freefire/check'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ uid: slot.uid, region: slot.region }),
      });
      const data = await res.json();
      if (data.success && data.profile) {
        handleUpdateSlot(slotId, { loading: false, profile: data.profile, error: null });
      } else {
        handleUpdateSlot(slotId, { loading: false, error: data.error || 'Failed to fetch profile' });
      }
    } catch (err: any) {
      handleUpdateSlot(slotId, { loading: false, error: err?.message || 'Network error' });
    }
  };

  const handleCompareSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validSlots = compareSlots.filter((s) => /^\d{6,12}$/.test(s.uid.trim()));
    if (validSlots.length < 2) return;

    setCompareSlots((prev) =>
      prev.map((s) => ({ ...s, loading: true, error: null, profile: null }))
    );

    const token = getStoredAuthToken();
    await Promise.all(
      compareSlots.map(async (slot) => {
        if (!/^\d{6,12}$/.test(slot.uid.trim())) {
          handleUpdateSlot(slot.id, { loading: false, error: 'Invalid UID' });
          return;
        }
        try {
          const res = await fetch(apiUrl('/api/freefire/check'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ uid: slot.uid.trim(), region: slot.region }),
          });
          const data = await res.json();
          if (data.success && data.profile) {
            handleUpdateSlot(slot.id, { loading: false, profile: data.profile, error: null });
          } else {
            handleUpdateSlot(slot.id, { loading: false, error: data.error || 'Check failed' });
          }
        } catch (err: any) {
          handleUpdateSlot(slot.id, { loading: false, error: err?.message || 'Network error' });
        }
      })
    );
    setHasCompared(true);
  };

  const anyCompareLoading = compareSlots.some((s) => s.loading);
  const uidsList = compareSlots.map((s) => s.uid.trim()).filter(Boolean);
  const hasDuplicateUids = new Set(uidsList).size !== uidsList.length;
  const canSubmitCompare = uidsList.length >= 2 && !hasDuplicateUids && !anyCompareLoading;

  const [recentChecks, setRecentChecks] = useState<AccountCheckLog[]>(() =>
    readLocalCheckHistory(currentUser?.id)
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [progress, setProgress] = useState<CheckProgressState>({ stage: 'idle', percent: 0 });
  const [charImgError, setCharImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [defaultBannerFallbackFailed, setDefaultBannerFallbackFailed] = useState(false);
  const [regionMenuOpen, setRegionMenuOpen] = useState(false);
  const [regionSearch, setRegionSearch] = useState('');
  const [regionHighlightIdx, setRegionHighlightIdx] = useState(0);
  const regionDropdownRef = useRef<HTMLDivElement | null>(null);
  const regionSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Single inline Free Fire Likes panel inside inspected checker result
  const [likesDrawerOpen, setLikesDrawerOpen] = useState(false);
  const [likesCount, setLikesCount] = useState<FreeFireLikesCount>(25);
  const [likesRegion, setLikesRegion] = useState<ApiRegionCode>('AUTO');
  const [likesLoading, setLikesLoading] = useState(false);
  const submittingLikesRef = useRef(false);
  const lookupAbortRef = useRef<AbortController | null>(null);
  const likesAbortRef = useRef<AbortController | null>(null);
  const [likesProgress, setLikesProgress] = useState<CheckProgressState>({
    stage: 'idle',
    percent: 0,
  });
  const [likesResult, setLikesResult] = useState<FreeFireLikesOrderResult | null>(null);
  const [likesError, setLikesError] = useState<string | null>(null);
  const [likesRetryAfterSec, setLikesRetryAfterSec] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
      likesAbortRef.current?.abort();
    };
  }, []);

  // Load local check history immediately and sync with server history when signed in
  useEffect(() => {
    const userId = currentUser?.id ?? null;
    const localItems = readLocalCheckHistory(userId);
    setRecentChecks(localItems);
    setConfirmClearHistory(false);

    if (!userId) {
      setHistoryLoading(false);
      return;
    }

    let active = true;
    setHistoryLoading(true);
    void fetch(apiUrl('/api/freefire/check-history?limit=20'), {
      credentials: 'include',
      cache: 'no-store',
      headers: getAuthHeaders(getStoredAuthToken()),
    })
      .then((res) => readJsonSafe<{ logs?: AccountCheckLog[] }>(res))
      .then((parsed) => {
        if (!active || !parsed.ok || !parsed.data || !Array.isArray(parsed.data.logs)) return;
        const remoteValid = parsed.data.logs.filter(
          (entry) => entry && entry.success !== false && /^\d{6,12}$/.test(entry.uid)
        );
        if (remoteValid.length === 0) return;
        setRecentChecks((prev) => {
          const merged = mergeCheckHistory(prev, remoteValid);
          writeLocalCheckHistory(userId, merged);
          return merged;
        });
      })
      .catch(() => {
        // Keep local history silently if network fails
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const handleRemoveHistoryItem = useCallback(
    (uidToRemove: string) => {
      setRecentChecks((prev) => {
        const next = prev.filter((item) => item.uid !== uidToRemove);
        writeLocalCheckHistory(currentUser?.id ?? null, next);
        return next;
      });
    },
    [currentUser?.id]
  );

  const handleClearHistory = useCallback(() => {
    setRecentChecks([]);
    writeLocalCheckHistory(currentUser?.id ?? null, []);
    setHistorySearch('');
    setConfirmClearHistory(false);
  }, [currentUser?.id]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return recentChecks;
    return recentChecks.filter(
      (item) =>
        item.uid.toLowerCase().includes(q) ||
        item.nickname.toLowerCase().includes(q) ||
        String(item.region || '').toLowerCase().includes(q)
    );
  }, [recentChecks, historySearch]);

  const formatHistoryTime = useCallback(
    (iso: string) => formatAlgiersShortHistory(iso, lang),
    [lang]
  );

  const filteredActiveRegions = useMemo<ApiRegionCode[]>(() => {
    const q = regionSearch.trim().toLowerCase();
    if (!q) return activeRegions;
    return activeRegions.filter((code) => {
      const meta = REGION_META[code];
      return (
        code.toLowerCase().includes(q) ||
        (REGION_LABELS[code] || '').toLowerCase().includes(q) ||
        meta?.nameEn.toLowerCase().includes(q) ||
        meta?.nameAr.toLowerCase().includes(q) ||
        meta?.nameFr.toLowerCase().includes(q)
      );
    });
  }, [activeRegions, regionSearch]);

  useEffect(() => {
    if (!regionMenuOpen) return;
    const activeIdx = Math.max(0, filteredActiveRegions.indexOf(region));
    setRegionHighlightIdx(activeIdx);
    const focusTimer = window.setTimeout(() => {
      if (activeRegions.length > 4) {
        regionSearchInputRef.current?.focus();
      }
    }, 20);
    const handleClickOutside = (event: MouseEvent) => {
      if (
        regionDropdownRef.current &&
        !regionDropdownRef.current.contains(event.target as Node)
      ) {
        setRegionMenuOpen(false);
        setRegionSearch('');
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRegionMenuOpen(false);
        setRegionSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [regionMenuOpen, activeRegions.length, filteredActiveRegions, region]);

  const getRegionName = (code: ApiRegionCode) => {
    const meta = REGION_META[code];
    if (!meta) return code;
    return lang === 'ar' ? meta.nameAr : lang === 'fr' ? meta.nameFr : meta.nameEn;
  };

  const getRegionDesc = (code: ApiRegionCode) => {
    const meta = REGION_META[code];
    if (!meta) return REGION_LABELS[code] || code;
    return lang === 'ar' ? meta.descAr : lang === 'fr' ? meta.descFr : meta.descEn;
  };

  const handleRegionSelect = (code: ApiRegionCode) => {
    setRegion(code as CheckerRegion);
    setRegionMenuOpen(false);
    setRegionSearch('');
  };

  const handleRegionKeyDown = (event: React.KeyboardEvent) => {
    if (!regionMenuOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        setRegionMenuOpen(true);
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setRegionHighlightIdx((prev) =>
        filteredActiveRegions.length === 0 ? 0 : (prev + 1) % filteredActiveRegions.length
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setRegionHighlightIdx((prev) =>
        filteredActiveRegions.length === 0
          ? 0
          : (prev - 1 + filteredActiveRegions.length) % filteredActiveRegions.length
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredActiveRegions[regionHighlightIdx];
      if (target) {
        handleRegionSelect(target);
      }
    }
  };

  useEffect(() => {
    if (!activeRegions.includes(region) && activeRegions[0]) {
      setRegion(activeRegions[0]);
    }
  }, [activeRegions, region]);

  useEffect(() => {
    if (!likesRetryAfterSec || likesRetryAfterSec <= 0) return;
    const timer = window.setInterval(() => {
      setLikesRetryAfterSec((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [likesRetryAfterSec]);

  const runCheck = async (targetUid: string, targetRegion: ApiRegionCode) => {
    {
      const uiFlag = publicConfig?.featureFlags?.freefire_ui;
      const checkerFlag = publicConfig?.featureFlags?.freefire_checker;
      const blocked =
        uiFlag?.enabled === false ? uiFlag : checkerFlag?.enabled === false ? checkerFlag : null;
      if (blocked || sectionDisabled) {
        onFeatureDisabled?.({
          title: blocked?.alertTitle || 'غير متوفر حالياً',
          message:
            blocked?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
          featureLabel: blocked?.label || 'فحص حسابات Free Fire',
        });
        return;
      }
    }
    const cleanUid = targetUid.trim();
    if (!currentUser) {
      setProgress({ stage: 'idle', percent: 0 });
      setError(authRequiredMessage);
      onRequireAuth?.('login', authRequiredMessage);
      return;
    }
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setProgress({ stage: 'idle', percent: 0 });
      setError(
        'أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID.'
      );
      return;
    }

    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setProfile(null);
    setCharImgError(false);
    setBannerImgError(false);
    setDefaultBannerFallbackFailed(false);
    setLikesDrawerOpen(false);
    setLikesResult(null);
    setLikesError(null);
    setLikesRetryAfterSec(null);
    setLikesProgress({ stage: 'idle', percent: 0 });
    setProgress({ stage: 'connecting', percent: 12 });

    try {
      const result = await streamAccountCheck<FreeFireAccountProfile>({
        endpoint: '/api/freefire/check-account',
        headers: getAuthHeaders(getStoredAuthToken()),
        body: {
          uid: cleanUid,
          region: targetRegion,
        },
        signal: controller.signal,
        onProgress: setProgress,
        onPartial: (partialProfile) => {
          setProfile((prev) => {
            if (!prev || prev.uid !== partialProfile.uid) return partialProfile;
            return {
              ...prev,
              ...partialProfile,
              bannerUrl: partialProfile.bannerUrl || prev.bannerUrl,
              avatarUrl: partialProfile.avatarUrl || prev.avatarUrl,
              primeBannerUrl: partialProfile.primeBannerUrl || prev.primeBannerUrl,
              equippedItems:
                partialProfile.equippedItems && partialProfile.equippedItems.length > 0
                  ? partialProfile.equippedItems
                  : prev.equippedItems,
              emotes:
                partialProfile.emotes && partialProfile.emotes.length > 0
                  ? partialProfile.emotes
                  : prev.emotes,
              badges:
                partialProfile.badges && partialProfile.badges.length > 0
                  ? partialProfile.badges
                  : prev.badges,
              decorations:
                partialProfile.decorations && partialProfile.decorations.length > 0
                  ? partialProfile.decorations
                  : prev.decorations,
            };
          });
        },
      });

      if (result.aborted) return;

      if (!result.ok || !result.profile) {
        if (result.status === 401) {
          setError(authRequiredMessage);
          onRequireAuth?.('login', authRequiredMessage);
          return;
        }
        if (result.featureDisabled) {
          onFeatureDisabled?.({
            title: result.alertTitle || 'غير متوفر حالياً',
            message:
              result.alertMessage ||
              result.error ||
              'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
            featureLabel: 'فحص حسابات Free Fire',
          });
          setError(null);
          return;
        }
        let errorMessage = '';
        if (result.error) {
          errorMessage =
            isAdmin && result.errorCode
              ? `[${result.errorCode}] ${result.error}`
              : result.error;
        } else if (result.errorCode === 'INVALID_UID') {
          errorMessage =
            lang === 'en'
              ? 'Invalid Player ID (UID). Please enter 6 to 12 digits.'
              : lang === 'fr'
              ? 'UID invalide. Veuillez saisir 6 à 12 chiffres.'
              : 'معرّف اللاعب (UID) غير صالح. أدخل 6 إلى 12 رقماً.';
        } else if (result.errorCode === 'REGION_UNSUPPORTED') {
          errorMessage =
            lang === 'en'
              ? 'The selected region is not currently supported.'
              : lang === 'fr'
              ? 'La région sélectionnée n’est pas prise en charge actuellement.'
              : 'المنطقة المختارة غير متوفرة حالياً.';
        } else if (result.errorCode === 'TIMEOUT' || result.status === 504) {
          errorMessage = isAdmin && activeProviderLabel
            ? `انتهت مهلة الاتصال بمزوّدات ${activeProviderLabel} (TIMEOUT). يرجى المحاولة لاحقاً.`
            : lang === 'en'
            ? 'The lookup request timed out. Please try again shortly.'
            : lang === 'fr'
            ? 'Délai de connexion dépassé. Veuillez réessayer.'
            : 'استغرقت عملية الفحص وقتاً أطول من المعتاد. يرجى المحاولة مرة أخرى بعد قليل.';
        } else if (result.errorCode === 'ACCOUNT_NOT_FOUND' || result.status === 404) {
          errorMessage =
            lang === 'en'
              ? 'No Free Fire account was found for this UID.'
              : lang === 'fr'
              ? 'Aucun compte Free Fire trouvé pour cet UID.'
              : 'لم يتم العثور على حساب Free Fire مطابق لهذا المعرّف (UID).';
        } else if (result.status === 403) {
          errorMessage = isAdmin
            ? 'تم رفض الوصول من خادم الفحص (403 Forbidden).'
            : 'تعذّر إتمام الطلب حالياً. يرجى المحاولة لاحقاً.';
        } else if (result.status === 429 || result.errorCode === 'COOLDOWN_ACTIVE') {
          setCooldownRemaining(30);
          errorMessage =
            lang === 'ar'
              ? 'يرجى الانتظار قبل إجراء فحص جديد'
              : lang === 'fr'
              ? 'Veuillez patienter avant de lancer une nouvelle vérification.'
              : 'Please wait before performing a new check.';
        } else if (result.status === 0) {
          const reachable = await probeServerReachability({ force: true });
          errorMessage = reachable
            ? getServiceUnavailableMessage('freefire', lang)
            : getNetworkOfflineMessage('freefire', lang);
        } else if (result.errorCode === 'PROVIDER_UNAVAILABLE' || result.status >= 500) {
          markServerOnline();
          errorMessage = isAdmin
            ? `المزوّدات متعطلة مؤقتاً (${result.status || 503}) · هذا خلل مؤقت في الخدمة وليس دليلاً على عدم وجود الحساب.`
            : lang === 'en'
            ? 'The lookup service is temporarily busy. Please try again in a few moments.'
            : lang === 'fr'
            ? 'Le service de vérification est temporairement occupé. Veuillez réessayer.'
            : 'خدمة الفحص مشغولة أو غير متاحة مؤقتاً. يرجى المحاولة بعد قليل (لا يعني ذلك عدم وجود الحساب).';
        } else {
          markServerOnline();
          errorMessage = isAdmin && activeProviderLabel
            ? `تعذّر جلب بيانات الحساب من مزود ${activeProviderLabel}.`
            : 'تعذّر جلب بيانات الحساب حالياً.';
        }
        setError(errorMessage);
        onDiagnosticChange?.({
          page: 'checker',
          lastCheckedUid: cleanUid,
          lastRegion: targetRegion,
          lastFailedCode: result.errorCode || (result.status ? String(result.status) : 'NETWORK_ERROR'),
          lastFailedMessage: errorMessage.slice(0, 200),
        });
      } else {
        markServerOnline();
        setCooldownRemaining(30);
        const fetchedProfile = result.profile;
        setProfile(fetchedProfile);
        onDiagnosticChange?.({
          page: 'checker',
          lastCheckedUid: fetchedProfile.uid,
          lastRegion: String(fetchedProfile.accountRegion || targetRegion),
          lastFailedCode: undefined,
          lastFailedMessage: undefined,
        });
        const normalizedAccountRegion = fetchedProfile.accountRegion?.toUpperCase() as
          | ApiRegionCode
          | undefined;
        if (normalizedAccountRegion && likesSupportedRegions.includes(normalizedAccountRegion)) {
          setLikesRegion(normalizedAccountRegion);
        } else if (likesSupportedRegions.includes(targetRegion)) {
          setLikesRegion(targetRegion);
        } else {
          setLikesRegion('AUTO');
        }

        setRecentChecks((prev) => {
          const nextEntry: AccountCheckLog = {
            id: `${fetchedProfile.uid}-${Date.now()}`,
            userId: currentUser?.id ?? null,
            uid: fetchedProfile.uid,
            region: fetchedProfile.region,
            nickname: fetchedProfile.nickname,
            level: fetchedProfile.level ?? 0,
            success: true,
            checkedAt: fetchedProfile.checkedAt || new Date().toISOString(),
          };
          const next = mergeCheckHistory([nextEntry], prev);
          writeLocalCheckHistory(currentUser?.id ?? null, next);
          return next;
        });
      }
    } catch {
      if (controller.signal.aborted) return;
      setProgress({ stage: 'error', percent: 0 });
      const reachable = await probeServerReachability({ force: true });
      const msg = reachable
        ? getServiceUnavailableMessage('freefire', lang)
        : getNetworkOfflineMessage('freefire', lang);
      setError(msg);
      onDiagnosticChange?.({
        page: 'checker',
        lastCheckedUid: cleanUid,
        lastRegion: targetRegion,
        lastFailedCode: reachable ? 'SERVICE_UNAVAILABLE' : 'NETWORK_ERROR',
        lastFailedMessage: msg,
      });
    } finally {
      if (lookupAbortRef.current === controller) {
        lookupAbortRef.current = null;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (initialUid && /^\d{6,12}$/.test(initialUid)) {
      setUid(initialUid);
    }
  }, [initialUid]);

  const showLikesFeature =
    isFeatureVisibleToUser(publicConfig, 'freefire_ui', isAdmin) &&
    isFeatureVisibleToUser(publicConfig, 'freefire_likes', isAdmin);

  const likesDisabledByFlag =
    publicConfig?.featureFlags?.freefire_ui?.enabled === false ||
    (publicConfig?.featureFlags?.freefire_ui?.status &&
      publicConfig.featureFlags.freefire_ui.status !== 'active') ||
    publicConfig?.featureFlags?.freefire_likes?.enabled === false ||
    (publicConfig?.featureFlags?.freefire_likes?.status &&
      publicConfig.featureFlags.freefire_likes.status !== 'active') ||
    sectionDisabled;

  useEffect(() => {
    if (likesDisabledByFlag && likesDrawerOpen) {
      setLikesDrawerOpen(false);
    }
  }, [likesDisabledByFlag, likesDrawerOpen]);

  const handleToggleLikesDrawer = () => {
    if (!likesDrawerOpen) {
      const uiFlag = publicConfig?.featureFlags?.freefire_ui;
      const likesFlag = publicConfig?.featureFlags?.freefire_likes;
      const blocked =
        uiFlag?.enabled === false ? uiFlag : likesFlag?.enabled === false ? likesFlag : null;
      if (blocked || sectionDisabled) {
        onFeatureDisabled?.({
          title: blocked?.alertTitle || 'غير متوفر حالياً',
          message:
            blocked?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
          featureLabel: blocked?.label || 'خدمة زيادة الإعجابات',
        });
        return;
      }
    }
    setLikesDrawerOpen((prev) => {
      const next = !prev;
      if (next) {
        setLikesError(null);
      }
      return next;
    });
  };

  const handleSendLikes = async () => {
    if (!profile) return;
    if (submittingLikesRef.current || likesLoading) return;

    {
      const uiFlag = publicConfig?.featureFlags?.freefire_ui;
      const likesFlag = publicConfig?.featureFlags?.freefire_likes;
      const blocked =
        uiFlag?.enabled === false ? uiFlag : likesFlag?.enabled === false ? likesFlag : null;
      if (blocked || sectionDisabled) {
        setLikesDrawerOpen(false);
        onFeatureDisabled?.({
          title: blocked?.alertTitle || 'غير متوفر حالياً',
          message:
            blocked?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
          featureLabel: blocked?.label || 'خدمة زيادة الإعجابات',
        });
        return;
      }
    }

    if (likesRetryAfterSec && likesRetryAfterSec > 0) {
      setLikesError(
        lang === 'ar'
          ? `يرجى الانتظار ${likesRetryAfterSec} ثانية قبل إعادة المحاولة.`
          : `Please wait ${likesRetryAfterSec}s before retrying.`
      );
      return;
    }

    submittingLikesRef.current = true;
    setLikesLoading(true);
    setLikesError(null);
    setLikesResult(null);
    setLikesProgress({ stage: 'connecting', percent: 14 });

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      likesAbortRef.current?.abort();
      const controller = new AbortController();
      likesAbortRef.current = controller;

      const token = getStoredAuthToken();
      const outcome = await streamFreeFireLikesOrder({
        body: {
          uid: profile.uid,
          count: likesCount,
          region: likesRegion,
          idempotencyKey,
          lang,
        },
        headers: getAuthHeaders(token),
        signal: controller.signal,
        onProgress: setLikesProgress,
      });

      if (outcome.aborted) return;

      if (!outcome.ok || !outcome.result) {
        if (outcome.status === 401) {
          const authMsg =
            lang === 'ar'
              ? 'يجب تسجيل الدخول أولاً لاستخدام خدمة زيادة الإعجابات.'
              : lang === 'fr'
              ? 'Veuillez vous connecter pour utiliser le service de Likes.'
              : 'Please sign in first to use the Likes service.';
          setLikesError(authMsg);
          onRequireAuth?.('login', authMsg);
          return;
        }
        if (outcome.featureDisabled) {
          onFeatureDisabled?.({
            title: outcome.alertTitle || 'غير متوفر حالياً',
            message:
              outcome.alertMessage ||
              outcome.error ||
              'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
            featureLabel: 'خدمة زيادة الإعجابات',
          });
          setLikesError(null);
          return;
        }
        if (typeof outcome.retryAfterSec === 'number' && outcome.retryAfterSec > 0) {
          setLikesRetryAfterSec(outcome.retryAfterSec);
        }
        if (outcome.status === 0) {
          const reachable = await probeServerReachability({ force: true });
          setLikesError(
            reachable
              ? getServiceUnavailableMessage('likes', lang)
              : getNetworkOfflineMessage('likes', lang)
          );
        } else {
          markServerOnline();
          setLikesError(
            outcome.error ||
              (outcome.status === 503
                ? lang === 'ar'
                  ? 'خدمة زيادة الإعجابات غير مضبوطة حالياً من الإدارة. يجب تفعيل مزوّد Likes حقيقي من لوحة الإدارة أولاً.'
                  : 'Free Fire Likes provider is not configured by the administrator yet.'
                : outcome.status === 429
                ? lang === 'ar'
                  ? 'تم تجاوز حد الطلبات المسموح به مؤقتاً (429). يرجى الانتظار لحظات.'
                  : 'Rate limit exceeded (429). Please wait a moment.'
                : lang === 'ar'
                ? `تعذّر تنفيذ طلب زيادة الإعجابات (${outcome.status}).`
                : `Failed to execute Free Fire Likes request (${outcome.status}).`)
          );
        }
      } else {
        markServerOnline();
        setLikesResult(outcome.result);
        const verifiedAfter = outcome.result.likesAfter;
        if (typeof verifiedAfter === 'number' && Number.isFinite(verifiedAfter)) {
          setProfile((prev) => (prev ? { ...prev, likes: verifiedAfter } : prev));
        }
      }
    } catch {
      if (likesAbortRef.current?.signal.aborted) return;
      setLikesProgress({ stage: 'error', percent: 0 });
      const reachable = await probeServerReachability({ force: true });
      setLikesError(
        reachable
          ? getServiceUnavailableMessage('likes', lang)
          : getNetworkOfflineMessage('likes', lang)
      );
    } finally {
      likesAbortRef.current = null;
      submittingLikesRef.current = false;
      setLikesLoading(false);
    }
  };

  useEffect(() => {
    setBannerImgError(false);
  }, [profile?.uid, profile?.bannerUrl]);

  const defaultBannerSrc = '/assets/freefire/ff_hero_bg.webp';
  const candidateBannerUrl = profile?.bannerUrl ? apiUrl(profile.bannerUrl) : null;
  const resolvedBannerSrc =
    candidateBannerUrl && !bannerImgError && !isImageUrlFailed(candidateBannerUrl)
      ? candidateBannerUrl
      : defaultBannerFallbackFailed
      ? '/assets/freefire/ff_hero_bg.jpg'
      : defaultBannerSrc;

  return (
    <section id="checker" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wider text-[#00E5FF]">
              {lang === 'ar'
                ? '01. فحص الحساب المباشر'
                : lang === 'fr'
                ? '01. VÉRIFICATEUR EN DIRECT'
                : '01. LIVE ACCOUNT CHECKER'}
              {isAdmin && activeProviderLabel ? ` · ${activeProviderLabel.toUpperCase()}` : ''}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance break-words">
              {lang === 'ar'
                ? 'فحص معلومات حساب Free Fire'
                : lang === 'fr'
                ? 'Vérificateur de compte Free Fire'
                : 'Free Fire Account Information Checker'}
            </h2>
          </div>
          <div className="flex flex-col items-start md:items-end gap-2 min-w-0">
            <p className="max-w-md text-sm text-[#94A3B8]">
              {lang === 'ar' ? (
                <>
                  متصل عبر{' '}
                  <span className="text-[#F8FAFC] font-semibold">
                    {isAdmin && activeProviderLabel ? activeProviderLabel : 'محرك KRYPTON الآمن'}
                  </span>{' '}
                  من الخادم مباشرة دون كلمة مرور أو رمز تحقق ودون أي بيانات وهمية.
                </>
              ) : lang === 'fr' ? (
                <>
                  Connecté via{' '}
                  <span className="text-[#F8FAFC] font-semibold">
                    {isAdmin && activeProviderLabel ? activeProviderLabel : 'KRYPTON Secure Engine'}
                  </span>{' '}
                  avec mise en cache intelligente. Aucun mot de passe ni OTP requis, aucune donnée inventée.
                </>
              ) : (
                <>
                  Connected via{' '}
                  <span className="text-[#F8FAFC] font-semibold">
                    {isAdmin && activeProviderLabel ? activeProviderLabel : 'KRYPTON Secure Engine'}
                  </span>{' '}
                  on our secure backend with intelligent caching. No password or OTP is required, and no data is ever fabricated.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 min-w-0 rounded-2xl krypton-surface p-4 sm:p-8 flex flex-col justify-between gap-6">
            {sectionDisabled && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-bold">
                    {lang === 'ar'
                      ? 'قسم فحص Free Fire متوقف مؤقتاً من الإدارة'
                      : lang === 'fr'
                      ? 'Vérificateur Free Fire temporairement suspendu'
                      : 'Free Fire Checker Temporarily Paused'}
                  </div>
                  <p className="text-amber-100/85">
                    {lang === 'ar'
                      ? 'تم إيقاف هذا القسم مؤقتاً من إعدادات المشرف.'
                      : lang === 'fr'
                      ? 'Cette section a été temporairement désactivée par l’administrateur.'
                      : 'This section has been temporarily paused in Admin settings.'}
                  </p>
                </div>
              </div>
            )}

            {!apiConfigured && !sectionDisabled && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-bold">
                    {lang === 'ar'
                      ? 'خدمة فحص Free Fire غير متوفرة مؤقتاً'
                      : lang === 'fr'
                      ? 'Service Free Fire temporairement indisponible'
                      : 'Free Fire Checker Temporarily Unavailable'}
                  </div>
                  <p className="text-amber-100/85">
                    {lang === 'ar'
                      ? 'لا يعرض النظام أي نتائج وهمية عند تعذّر الاتصال بالمزوّد. يرجى المحاولة لاحقاً.'
                      : lang === 'fr'
                      ? 'Le système n’affiche jamais de faux résultats lorsque le fournisseur est indisponible. Réessayez plus tard.'
                      : 'Zero fake results are ever shown when the upstream provider is unavailable. Please try again later.'}
                  </p>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runCheck(uid, region);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="ff-uid-input"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    {lang === 'ar'
                      ? 'معرّف اللاعب في Free Fire (UID)'
                      : lang === 'fr'
                      ? 'Identifiant joueur Free Fire (UID)'
                      : 'Free Fire Player UID'}
                  </label>
                  <input
                    id="ff-uid-input"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={uid}
                    onChange={(e) => setUid(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder={
                      lang === 'ar'
                        ? 'أدخل 6 إلى 12 رقماً'
                        : lang === 'fr'
                        ? 'UID à 6–12 chiffres'
                        : 'Enter 6-12 digit UID'
                    }
                    className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#00E5FF] focus:outline-none transition-colors"
                  />
                </div>

                <div className={`sm:col-span-4 relative ${regionMenuOpen ? 'z-30' : 'z-10'}`} ref={regionDropdownRef}>
                  <label
                    htmlFor="ff-region-select"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    {lang === 'ar'
                      ? 'السيرفر / المنطقة'
                      : lang === 'fr'
                      ? 'Région du serveur'
                      : 'Supported Region'}
                  </label>
                  <button
                    id="ff-region-select"
                    type="button"
                    role="combobox"
                    aria-haspopup="listbox"
                    aria-expanded={regionMenuOpen}
                    aria-controls="ff-region-listbox"
                    onClick={() => setRegionMenuOpen((prev) => !prev)}
                    onKeyDown={handleRegionKeyDown}
                    className={`w-full min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-sm text-[#F8FAFC] transition-all cursor-pointer ${
                      regionMenuOpen
                        ? 'border-[#00E5FF] bg-[#0B1122] ring-2 ring-[#00E5FF]/20 shadow-[0_0_20px_rgba(0,229,255,0.14)]'
                        : 'border-white/10 bg-[#080B16] hover:border-[#00E5FF]/45 hover:bg-[#0B1122]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-sm leading-none ${
                          region === 'AUTO'
                            ? 'border-[#00E5FF]/40 bg-[#00E5FF]/12 text-[#00E5FF]'
                            : 'border-white/12 bg-white/5'
                        }`}
                      >
                        {region === 'AUTO' ? (
                          <Globe className="h-4 w-4" />
                        ) : (
                          REGION_META[region]?.flag || '🌐'
                        )}
                      </span>
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular text-[11px] font-bold tracking-wide text-[#00E5FF] shrink-0">
                          {region}
                        </span>
                        <span className="text-sm font-medium text-[#F8FAFC] truncate">
                          {getRegionName(region)}
                        </span>
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${
                        regionMenuOpen ? 'rotate-180 text-[#00E5FF]' : ''
                      }`}
                    />
                  </button>

                  {regionMenuOpen && (
                    <div
                      id="ff-region-listbox"
                      role="listbox"
                      aria-label={
                        lang === 'ar'
                          ? 'اختر سيرفر المنطقة'
                          : lang === 'fr'
                          ? 'Choisir la région du serveur'
                          : 'Select server region'
                      }
                      className="absolute start-0 end-0 sm:min-w-[290px] top-[calc(100%+0.5rem)] z-50 rounded-2xl border border-[#00E5FF]/35 bg-[#0A0F1E]/98 backdrop-blur-xl overflow-hidden"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0E1529]/90 px-3.5 py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Server className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
                          <span className="text-[11px] font-bold tracking-wide text-[#E2E8F0] truncate">
                            {lang === 'ar'
                              ? 'سيرفرات Free Fire المتاحة'
                              : lang === 'fr'
                              ? 'Serveurs Free Fire actifs'
                              : 'Active Free Fire Regions'}
                          </span>
                        </div>
                        <span className="rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/12 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-[#00E5FF] shrink-0">
                          {activeRegions.length}
                        </span>
                      </div>

                      {activeRegions.length > 4 && (
                        <div className="border-b border-white/10 bg-[#080C18]/90 px-3 py-2">
                          <div className="relative flex items-center">
                            <Search className="pointer-events-none absolute start-2.5 h-3.5 w-3.5 text-[#64748B]" />
                            <input
                              ref={regionSearchInputRef}
                              type="text"
                              value={regionSearch}
                              onChange={(e) => {
                                setRegionSearch(e.target.value);
                                setRegionHighlightIdx(0);
                              }}
                              onKeyDown={handleRegionKeyDown}
                              placeholder={
                                lang === 'ar'
                                  ? 'ابحث عن دولة أو رمز...'
                                  : lang === 'fr'
                                  ? 'Rechercher un pays ou code...'
                                  : 'Search region or code...'
                              }
                              className="w-full rounded-lg border border-white/10 bg-[#0F172A] ps-8 pe-7 py-1.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none transition-colors"
                            />
                            {regionSearch && (
                              <button
                                type="button"
                                onClick={() => setRegionSearch('')}
                                aria-label="Clear search"
                                className="absolute end-2 text-[#64748B] hover:text-[#F8FAFC] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="max-h-72 overflow-y-auto p-1.5 space-y-1">
                        {filteredActiveRegions.length === 0 ? (
                          <div className="px-3 py-5 text-center text-xs text-[#94A3B8]">
                            {lang === 'ar'
                              ? 'لا توجد منطقة مطابقة.'
                              : lang === 'fr'
                              ? 'Aucune région trouvée.'
                              : 'No matching region found.'}
                          </div>
                        ) : (
                          filteredActiveRegions.map((code, idx) => {
                            const selected = code === region;
                            const highlighted = idx === regionHighlightIdx;
                            const isAuto = code === 'AUTO';
                            return (
                              <button
                                key={code}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                onMouseEnter={() => setRegionHighlightIdx(idx)}
                                onClick={() => handleRegionSelect(code)}
                                className={`w-full min-h-[46px] flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-start transition-all cursor-pointer ${
                                  selected
                                    ? 'border-[#00E5FF]/45 bg-[#00E5FF]/12 text-[#F8FAFC] shadow-[inset_0_0_0_1px_rgba(0,229,255,0.12)]'
                                    : highlighted
                                    ? 'border-white/10 bg-white/[0.06] text-[#F8FAFC]'
                                    : 'border-transparent bg-transparent text-[#CBD5E1] hover:border-white/10 hover:bg-white/[0.04]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-base leading-none ${
                                      selected || isAuto
                                        ? 'border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]'
                                        : 'border-white/10 bg-[#0F172A]'
                                    }`}
                                  >
                                    {isAuto ? (
                                      <Globe className="h-4 w-4" />
                                    ) : (
                                      REGION_META[code]?.flag || '🌐'
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC] truncate">
                                        {getRegionName(code)}
                                      </span>
                                      <span
                                        className={`rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold tracking-wider shrink-0 ${
                                          selected
                                            ? 'bg-[#00E5FF]/20 text-[#00E5FF]'
                                            : 'bg-white/10 text-[#94A3B8]'
                                        }`}
                                      >
                                        {code}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-[#94A3B8] truncate">
                                      {getRegionDesc(code)}
                                    </div>
                                  </div>
                                </div>
                                {selected && (
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00E5FF]/20 border border-[#00E5FF]/45 text-[#00E5FF]">
                                    <Check className="h-3.5 w-3.5" />
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={loading || cooldownRemaining > 0}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-3 text-sm font-bold text-[#080B16] hover:bg-[#38EEFF] active:scale-[0.98] disabled:opacity-60 transition-all min-h-[46px] cursor-pointer whitespace-nowrap shadow-md shadow-[#00E5FF]/15"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : cooldownRemaining > 0 ? (
                      <Clock className="h-4 w-4 animate-pulse" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    <span>
                      {cooldownRemaining > 0
                        ? lang === 'ar'
                          ? `يرجى الانتظار (${cooldownRemaining}ث)`
                          : lang === 'fr'
                          ? `Patientez (${cooldownRemaining}s)`
                          : `Please wait (${cooldownRemaining}s)`
                        : loading
                        ? lang === 'ar'
                          ? 'جاري الفحص...'
                          : lang === 'fr'
                          ? 'Vérification...'
                          : 'Checking'
                        : lang === 'ar'
                        ? 'فحص الحساب'
                        : lang === 'fr'
                        ? 'Inspecter UID'
                        : 'Inspect UID'}
                    </span>
                  </button>
                </div>
              </div>

              {!profile && (
                <div className={`pt-2 grid gap-3 items-stretch ${showLikesFeature ? 'grid-cols-2' : 'grid-cols-1'}`}>
                  <CompareCard onClick={() => setComparisonModalOpen(true)} lang={lang} />
                  {showLikesFeature && (
                    <LikesCard
                      onClick={() => {
                        if (onOpenLikesPage) {
                          onOpenLikesPage();
                        } else if (typeof window !== 'undefined') {
                          window.history.pushState(null, '', '/likes');
                          window.dispatchEvent(new PopStateEvent('popstate'));
                        }
                      }}
                      lang={lang}
                    />
                  )}
                </div>
              )}

              <AccountCheckProgressBar
                game="freefire"
                stage={progress.stage}
                percent={progress.percent}
                lang={lang}
                providerLabel={isAdmin ? activeProviderLabel : null}
              />

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
                >
                  {error}
                </div>
              )}
            </form>

            {comparisonModalOpen && (
              <div className="mt-4">
                <AccountComparisonModal
                  slots={compareSlots}
                  onUpdateSlot={handleUpdateSlot}
                  onAddSlot={handleAddSlot}
                  onRemoveSlot={handleRemoveSlot}
                  onCompare={handleCompareSubmit}
                  onReset={handleResetCompare}
                  onRetrySlot={handleRetrySlot}
                  anyLoading={anyCompareLoading}
                  hasCompared={hasCompared}
                  hasDuplicateUids={hasDuplicateUids}
                  canSubmit={canSubmitCompare}
                  lang={lang}
                />
              </div>
            )}

            {/* Real Free Fire Profile Output */}
            {profile ? (
              <AccountResultsDashboard
                profile={profile}
                resolvedBannerSrc={resolvedBannerSrc}
                onBannerError={() => {
                  if (candidateBannerUrl && !bannerImgError) {
                    markImageUrlFailed(candidateBannerUrl);
                    setBannerImgError(true);
                  } else if (!defaultBannerFallbackFailed) {
                    setDefaultBannerFallbackFailed(true);
                  }
                }}
                dnaEnabled={
                  Boolean(dnaEnabled) &&
                  isFeatureVisibleToUser(publicConfig, 'dna_card', isAdmin)
                }
                likesEnabled={showLikesFeature}
                onOpenDnaCard={onOpenDnaCard}
                likesDrawerOpen={likesDrawerOpen}
                onToggleLikesDrawer={handleToggleLikesDrawer}
                isAdmin={isAdmin}
                likesDrawerNode={
                  likesDrawerOpen ? (
                    <div
                    id="ff-likes-inline-panel"
                    data-testid="ff-likes-inline-panel"
                    className="border-b border-[#00E5FF]/30 bg-[#0E1326]/95 p-4 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
                          <Heart className="h-4 w-4 text-rose-400 fill-rose-400 shrink-0" />
                          <span>
                            {lang === 'ar'
                              ? 'إرسال إعجابات Free Fire الحقيقية للحساب'
                              : lang === 'fr'
                              ? 'Envoyer des Likes Free Fire réels'
                              : 'Send Real Free Fire Likes'}
                          </span>
                        </div>
                        <p className="text-xs text-[#94A3B8]">
                          {lang === 'ar'
                            ? `الحساب المستهدف: ${profile.nickname} (${profile.uid}) · اختر الحزمة وسيتم تنفيذ الطلب عبر الخادم الآمن.`
                            : `Target: ${profile.nickname} (${profile.uid}) · Choose a package to execute via the verified server API.`}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setLikesDrawerOpen(false)}
                        aria-label="Close likes panel"
                        className="rounded-lg border border-white/10 bg-[#080B16] p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {publicConfig && publicConfig.likesApiConfigured === false && (
                      <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 flex items-start gap-2.5">
                        <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                        <span>
                          {lang === 'ar'
                            ? 'تنبيه: مزوّد الإعجابات الخارجي غير مضبوط حالياً من لوحة الإدارة. لن يعرض الموقع أي نتيجة وهمية عند الإرسال.'
                            : 'Notice: External Likes API provider is not configured in Admin Dashboard yet. No fake success will ever be shown.'}
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      {/* Package Selector: 25 / 50 / 100 */}
                      <div className="md:col-span-6 space-y-1.5">
                        <span className="block text-[11px] font-semibold text-[#94A3B8]">
                          {lang === 'ar'
                            ? 'عدد الإعجابات المطلوب'
                            : lang === 'fr'
                            ? 'Nombre de Likes'
                            : 'Select Likes Package'}
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                          {LIKES_PACKAGES.filter((pkg) =>
                            likesSupportedCounts.includes(pkg.count)
                          ).map((pkg) => {
                            const selected = likesCount === pkg.count;
                            return (
                              <button
                                key={pkg.count}
                                type="button"
                                disabled={likesLoading}
                                onClick={() => setLikesCount(pkg.count)}
                                className={`rounded-xl border p-2.5 text-center transition-all cursor-pointer active:scale-[0.98] ${
                                  selected
                                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#F8FAFC] shadow-sm shadow-[#00E5FF]/20'
                                    : 'border-white/10 bg-[#080B16] text-[#94A3B8] hover:border-white/30 hover:text-[#F8FAFC]'
                                }`}
                              >
                                <div className="font-mono-tabular text-base font-extrabold text-[#00E5FF]">
                                  +{pkg.count}
                                </div>
                                <div className="text-[10px] mt-0.5 truncate">
                                  {lang === 'ar'
                                    ? pkg.arDesc
                                    : lang === 'fr'
                                    ? pkg.frDesc
                                    : pkg.enDesc}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Region Selector */}
                      <div className="md:col-span-3 space-y-1.5">
                        <label
                          htmlFor="checker-likes-region"
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8]"
                        >
                          <Globe className="h-3 w-3 text-[#00E5FF]" />
                          <span>{lang === 'ar' ? 'السيرفر' : 'Region'}</span>
                        </label>
                        <select
                          id="checker-likes-region"
                          value={likesRegion}
                          disabled={likesLoading}
                          onChange={(e) => setLikesRegion(e.target.value as ApiRegionCode)}
                          className="w-full min-h-[46px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                        >
                          {likesSupportedRegions.map((code) => (
                            <option key={code} value={code}>
                              {code}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Execute Button */}
                      <div className="md:col-span-3">
                        <button
                          type="button"
                          disabled={likesLoading || Boolean(likesRetryAfterSec && likesRetryAfterSec > 0)}
                          onClick={() => void handleSendLikes()}
                          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#00E5FF] px-4 py-2.5 text-xs font-extrabold text-[#080B16] hover:bg-[#38EEFF] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer shadow-md"
                        >
                          {likesLoading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>{lang === 'ar' ? 'جاري التنفيذ...' : 'Sending...'}</span>
                            </>
                          ) : (
                            <>
                              <Heart className="h-4 w-4 fill-[#080B16]" />
                              <span>
                                {lang === 'ar'
                                  ? `إرسال +${likesCount} إعجاب`
                                  : `Send +${likesCount} Likes`}
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <AccountCheckProgressBar
                      game="freefire"
                      stage={likesProgress.stage}
                      percent={likesProgress.percent}
                      lang={lang}
                      providerLabel={isAdmin ? (publicConfig?.likesProviderName || null) : null}
                    />

                    {likesError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-red-500/35 bg-red-500/10 p-3.5 text-xs text-red-200 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5">
                          <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                          <span>{likesError}</span>
                        </div>
                        {likesRetryAfterSec && likesRetryAfterSec > 0 && (
                          <span className="inline-flex items-center gap-1 font-mono-tabular text-amber-300 shrink-0">
                            <Clock className="h-3.5 w-3.5" />
                            {likesRetryAfterSec}s
                          </span>
                        )}
                      </div>
                    )}

                    {likesResult && (
                      <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-300">
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                            <span>{likesResult.message}</span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#E2E8F0]">
                            <Server className="h-3 w-3 text-[#00E5FF]" />
                            {isAdmin && likesResult.providerName ? `${likesResult.providerName} · ` : ''}{likesResult.latencyMs}ms
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="rounded-lg border border-white/10 bg-[#080B16]/80 p-2.5">
                            <div className="text-[10px] text-[#94A3B8]">
                              {lang === 'ar' ? 'الإعجابات قبل' : 'Before'}
                            </div>
                            <div className="font-mono-tabular font-bold text-[#F8FAFC] mt-0.5">
                              {typeof likesResult.likesBefore === 'number'
                                ? likesResult.likesBefore.toLocaleString()
                                : '—'}
                            </div>
                          </div>
                          <div className="rounded-lg border border-[#00E5FF]/30 bg-[#080B16]/80 p-2.5">
                            <div className="text-[10px] text-[#00E5FF]">
                              {lang === 'ar' ? 'تمت الإضافة' : 'Added'}
                            </div>
                            <div className="font-mono-tabular font-bold text-[#00E5FF] mt-0.5">
                              +{likesResult.likesAdded.toLocaleString()}
                            </div>
                          </div>
                          <div className="rounded-lg border border-emerald-400/30 bg-[#080B16]/80 p-2.5">
                            <div className="text-[10px] text-emerald-300">
                              {lang === 'ar' ? 'الإعجابات بعد' : 'After'}
                            </div>
                            <div className="font-mono-tabular font-bold text-emerald-300 mt-0.5">
                              {typeof likesResult.likesAfter === 'number'
                                ? likesResult.likesAfter.toLocaleString()
                                : '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  ) : null
                }
              />
            ) : loading ? (
              <div
                data-testid="account-checker-skeleton"
                className="rounded-xl border border-white/10 bg-[#080B16]/90 overflow-hidden animate-pulse"
              >
                <div className="h-44 bg-[#0E1326] border-b border-white/10 p-6 flex items-end justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 rounded-xl bg-white/10" />
                    <div className="space-y-2">
                      <div className="h-3 w-36 rounded bg-white/10" />
                      <div className="h-5 w-48 rounded bg-white/15" />
                    </div>
                  </div>
                  <div className="h-9 w-36 rounded-xl bg-white/10 hidden sm:block" />
                </div>
                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="h-20 rounded-xl border border-white/5 bg-[#0E1326]" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#080B16]/70 p-6 text-xs sm:text-sm text-[#94A3B8] text-center">
                {lang === 'ar' ? (
                  <>
                    أدخل معرف حساب Free Fire واضغط على{' '}
                    <strong className="text-[#F8FAFC]">فحص الحساب</strong> لجلب
                    البيانات الحقيقية والصور مباشرة من{' '}
                    <strong className="text-[#00E5FF]">
                      {isAdmin && activeProviderLabel ? activeProviderLabel : 'خوادم اللعبة الرسمية'}
                    </strong>
                    .
                  </>
                ) : lang === 'fr' ? (
                  <>
                    Saisissez un UID Free Fire et cliquez sur{' '}
                    <strong className="text-[#F8FAFC]">Inspecter UID</strong> pour récupérer
                    les données et visuels réels depuis{' '}
                    <strong className="text-[#00E5FF]">
                      {isAdmin && activeProviderLabel ? activeProviderLabel : 'les serveurs officiels'}
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Enter a Free Fire UID and click{' '}
                    <strong className="text-[#F8FAFC]">Inspect UID</strong> to fetch live
                    account details and artwork from{' '}
                    <strong className="text-[#00E5FF]">
                      {isAdmin && activeProviderLabel ? activeProviderLabel : 'official game servers'}
                    </strong>
                    .
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Official Free Fire Character Artwork + Real Recent Lookups */}
          <div className="lg:col-span-4 min-w-0 flex flex-col gap-6 pt-3 sm:pt-4">
            <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0E1326] min-h-[320px] lg:flex-1">
              {!charImgError ? (
                <div className="relative h-full w-full min-h-[320px] flex items-end justify-center bg-[#080B16] overflow-hidden">
                  <img
                    src="/assets/aistudio/ff-operative-card.webp"
                    alt="Free Fire Team Z 11 Artwork"
                    width={716}
                    height={728}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setCharImgError(true)}
                    className="absolute inset-0 h-full w-full object-cover object-[center_18%] scale-[1.03]"
                  />
                </div>
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#0E1326] to-[#080B16] flex items-center justify-center p-6 text-center text-sm text-[#94A3B8]">
                  Free Fire Operative Profile
                </div>
              )}
              <div className="absolute inset-0 z-20 bg-gradient-to-t from-[#080B16] via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-0 inset-x-0 z-30 p-5 flex items-center gap-3">
                <img
                  src="/assets/freefire/ff_app_icon.webp"
                  alt="Garena Free Fire official icon"
                  width={44}
                  height={44}
                  loading="lazy"
                  decoding="async"
                  className="h-11 w-11 rounded-xl border border-[#00E5FF]/45 object-cover shrink-0 shadow-lg"
                />
                <div className="min-w-0">
                  <div className="text-xs text-[#E2E8F0] truncate">
                    {isAdmin && activeProviderLabel ? `${activeProviderLabel.toUpperCase()} · ` : 'KRYPTON · '}
                    {lang === 'ar'
                      ? 'تحليل فوري مباشر'
                      : lang === 'fr'
                      ? 'DIAGNOSTIC EN TEMPS RÉEL'
                      : 'REAL-TIME DIAGNOSTICS'}
                  </div>
                  <div className="mt-0.5 text-base font-bold text-[#F8FAFC] truncate">
                    {lang === 'ar'
                      ? 'فحص مباشر بالمعرّف بدون كلمة مرور'
                      : lang === 'fr'
                      ? 'Vérification UID en direct sans mot de passe'
                      : 'Live Keyless UID Verification'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Persistent Free Fire Check History */}
        <div
          id="ff-check-history"
          className="mt-6 rounded-2xl krypton-surface p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/12 text-[#00E5FF]">
                <History className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
                    {lang === 'ar'
                      ? 'سجل فحوصات Free Fire'
                      : lang === 'fr'
                      ? 'Historique des vérifications'
                      : 'Free Fire Check History'}
                  </h3>
                  <span className="font-mono-tabular text-[11px] font-bold text-[#00E5FF] rounded-md border border-[#00E5FF]/30 bg-[#00E5FF]/10 px-1.5 py-0.5">
                    {recentChecks.length}
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8] truncate">
                  {lang === 'ar'
                    ? 'اضغط على أي حساب لإعادة فحصه فوراً.'
                    : lang === 'fr'
                    ? 'Cliquez sur un compte pour le revérifier instantanément.'
                    : 'Click any saved account to re-check it instantly.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {recentChecks.length > 3 && (
                <div className="relative flex-1 sm:flex-none sm:w-52">
                  <Search className="pointer-events-none h-3.5 w-3.5 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3" />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={
                      lang === 'ar'
                        ? 'بحث بالـ UID أو الاسم...'
                        : lang === 'fr'
                        ? 'Filtrer UID ou pseudo...'
                        : 'Filter UID or nickname...'
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#080B16] ps-8 pe-7 py-2 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#00E5FF]/60 focus:outline-none"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch('')}
                      aria-label="Clear filter"
                      className="absolute end-2 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {recentChecks.length > 0 && (
                confirmClearHistory ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-500/50 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{lang === 'ar' ? 'تأكيد المسح' : lang === 'fr' ? 'Confirmer' : 'Confirm'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="rounded-xl border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
                    >
                      {lang === 'ar' ? 'إلغاء' : lang === 'fr' ? 'Annuler' : 'Cancel'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#080B16] px-3 py-2 text-xs font-semibold text-[#94A3B8] hover:border-rose-400/50 hover:text-rose-300 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{lang === 'ar' ? 'مسح السجل' : lang === 'fr' ? 'Vider' : 'Clear'}</span>
                  </button>
                )
              )}
            </div>
          </div>

          {historyLoading && recentChecks.length === 0 ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#94A3B8]">
              <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" />
              <span>
                {lang === 'ar'
                  ? 'جاري تحميل سجل الفحوصات...'
                  : lang === 'fr'
                  ? 'Chargement de l’historique...'
                  : 'Loading check history...'}
              </span>
            </div>
          ) : filteredHistory.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredHistory.map((item) => {
                const normalizedItemRegion = String(item.region || '').toUpperCase() as ApiRegionCode;
                const resolvedRegion: ApiRegionCode = activeRegions.includes(normalizedItemRegion)
                  ? normalizedItemRegion
                  : 'AUTO';
                const formattedTime = formatHistoryTime(item.checkedAt);
                return (
                  <div
                    key={item.uid}
                    className="group relative rounded-xl border border-white/10 bg-[#080B16]/85 p-3.5 flex flex-col justify-between gap-2.5 hover:border-[#00E5FF]/45 transition-colors min-w-0"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemoveHistoryItem(item.uid)}
                      aria-label={
                        lang === 'ar'
                          ? `حذف ${item.uid} من السجل`
                          : `Remove ${item.uid} from history`
                      }
                      className="absolute top-2.5 end-2.5 rounded-lg p-1 text-[#64748B] hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setUid(item.uid);
                        setRegion(resolvedRegion);
                        void runCheck(item.uid, resolvedRegion);
                        document
                          .getElementById('checker')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="text-start space-y-1.5 min-w-0 pe-6 cursor-pointer"
                    >
                      <div
                        dir="auto"
                        className="text-sm font-bold text-[#F8FAFC] group-hover:text-[#00E5FF] transition-colors truncate"
                      >
                        {item.nickname || item.uid}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-tabular text-[#94A3B8]">
                        <span dir="ltr">{item.uid}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#CBD5E1]">{resolvedRegion}</span>
                      </div>
                    </button>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-tabular font-bold text-[#00E5FF] shrink-0">
                        {item.level > 0
                          ? `Lv.${item.level}`
                          : lang === 'ar'
                          ? 'غير متاح'
                          : 'N/A'}
                      </span>
                      <span className="text-[#64748B] truncate inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span className="truncate">{formattedTime}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#080B16]/50 px-4 py-8 text-center space-y-1.5">
              <History className="h-6 w-6 mx-auto text-[#64748B]" />
              <p className="text-xs sm:text-sm font-semibold text-[#CBD5E1]">
                {historySearch.trim()
                  ? lang === 'ar'
                    ? 'لا توجد نتائج مطابقة للبحث في السجل.'
                    : lang === 'fr'
                    ? 'Aucun résultat correspondant dans l’historique.'
                    : 'No matching checks in history.'
                  : lang === 'ar'
                  ? 'لا توجد فحوصات محفوظة بعد.'
                  : lang === 'fr'
                  ? 'Aucune vérification enregistrée pour le moment.'
                  : 'No saved checks yet.'}
              </p>
              {!historySearch.trim() && (
                <p className="text-[11px] text-[#64748B]">
                  {lang === 'ar'
                    ? 'سيُحفظ كل حساب Free Fire تفحصه تلقائياً هنا لسهولة الرجوع إليه.'
                    : lang === 'fr'
                    ? 'Chaque compte Free Fire vérifié sera automatiquement sauvegardé ici.'
                    : 'Every Free Fire account you inspect will automatically appear here for quick access.'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
