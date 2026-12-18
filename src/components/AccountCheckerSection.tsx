import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  Crown,
  Dna,
  Gem,
  Globe,
  Heart,
  Layers,
  Loader2,
  Search,
  Server,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiUrl, getAuthHeaders, getStoredAuthToken } from '../lib/api.ts';
import {
  streamAccountCheck,
  streamFreeFireLikesOrder,
  type CheckProgressState,
} from '../lib/checkStream.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  NFTOKEN_SUPPORTED_REGIONS,
  type AccountCheckLog,
  type ApiRegionCode,
  type AuthUser,
  type CheckerRegion,
  type FreeFireAccountProfile,
  type FreeFireLikesCount,
  type FreeFireLikesOrderResult,
  type PublicAppConfig,
} from '../types/krypton.ts';
import { AccountCheckProgressBar } from './AccountCheckProgressBar.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface AccountCheckerSectionProps {
  initialUid?: string;
  apiConfigured: boolean;
  publicConfig?: PublicAppConfig | null;
  currentUser?: AuthUser | null;
  dnaEnabled?: boolean;
  dnaCardCost?: number;
  onOpenDnaCard?: (profile: FreeFireAccountProfile) => void;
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

function formatDateReadable(iso?: string): string {
  if (!iso) return 'غير متاح';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'غير متاح';
  return d.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function AccountCheckerSection({
  initialUid,
  apiConfigured,
  publicConfig,
  currentUser,
  dnaEnabled = true,
  dnaCardCost = 5,
  onOpenDnaCard,
}: AccountCheckerSectionProps) {
  const { lang } = useI18n();
  const activeRegions: ApiRegionCode[] =
    publicConfig?.activeCheckerRegions && publicConfig.activeCheckerRegions.length > 0
      ? publicConfig.activeCheckerRegions
      : NFTOKEN_SUPPORTED_REGIONS.map((r) => r.code);
  const likesSupportedRegions: ApiRegionCode[] =
    publicConfig?.likesSupportedRegions && publicConfig.likesSupportedRegions.length > 0
      ? publicConfig.likesSupportedRegions
      : ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];
  const likesSupportedCounts: FreeFireLikesCount[] =
    publicConfig?.likesSupportedCounts && publicConfig.likesSupportedCounts.length > 0
      ? publicConfig.likesSupportedCounts
      : [25, 50, 100];

  const activeProviderLabel =
    publicConfig?.activeProviderName || 'AuraFFX (DevYasinX) FF API';
  const sectionDisabled = publicConfig?.freeFireEnabled === false;

  const [uid, setUid] = useState(initialUid || '');
  const [region, setRegion] = useState<ApiRegionCode>(activeRegions[0] || 'AUTO');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<FreeFireAccountProfile | null>(null);
  const [recentChecks, setRecentChecks] = useState<AccountCheckLog[]>([]);
  const [progress, setProgress] = useState<CheckProgressState>({ stage: 'idle', percent: 0 });
  const [charImgError, setCharImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [brokenAssetKeys, setBrokenAssetKeys] = useState<Record<string, boolean>>({});

  // Single inline Free Fire Likes panel inside inspected checker result
  const [likesDrawerOpen, setLikesDrawerOpen] = useState(false);
  const [likesCount, setLikesCount] = useState<FreeFireLikesCount>(25);
  const [likesRegion, setLikesRegion] = useState<ApiRegionCode>('AUTO');
  const [likesLoading, setLikesLoading] = useState(false);
  const submittingLikesRef = useRef(false);
  const [likesProgress, setLikesProgress] = useState<CheckProgressState>({
    stage: 'idle',
    percent: 0,
  });
  const [likesResult, setLikesResult] = useState<FreeFireLikesOrderResult | null>(null);
  const [likesError, setLikesError] = useState<string | null>(null);
  const [likesRetryAfterSec, setLikesRetryAfterSec] = useState<number | null>(null);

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
    if (loading) return;
    const cleanUid = targetUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setProgress({ stage: 'idle', percent: 0 });
      setError(
        'أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID.'
      );
      return;
    }

    setLoading(true);
    setError(null);
    setProfile(null);
    setCharImgError(false);
    setBannerImgError(false);
    setBrokenAssetKeys({});
    setLikesDrawerOpen(false);
    setLikesResult(null);
    setLikesError(null);
    setLikesRetryAfterSec(null);
    setLikesProgress({ stage: 'idle', percent: 0 });
    setProgress({ stage: 'connecting', percent: 12 });

    try {
      const result = await streamAccountCheck<FreeFireAccountProfile>({
        endpoint: '/api/freefire/check-account',
        body: {
          uid: cleanUid,
          region: targetRegion,
        },
        onProgress: setProgress,
      });

      if (!result.ok || !result.profile) {
        if (result.error) {
          setError(
            result.errorCode ? `[${result.errorCode}] ${result.error}` : result.error
          );
        } else if (result.errorCode === 'INVALID_UID') {
          setError('معرّف اللاعب (UID) غير صالح. أدخل 6 إلى 12 رقماً.');
        } else if (result.errorCode === 'REGION_UNSUPPORTED') {
          setError(`المنطقة المختارة غير مدعومة لدى المزوّدين المتاحين حالياً.`);
        } else if (result.errorCode === 'TIMEOUT' || result.status === 504) {
          setError(
            `انتهت مهلة الاتصال بمزوّدات ${activeProviderLabel} (TIMEOUT). يرجى المحاولة لاحقاً.`
          );
        } else if (result.errorCode === 'ACCOUNT_NOT_FOUND' || result.status === 404) {
          setError(
            `لم يتم العثور على الحساب لهذا الـ UID في ${activeProviderLabel} (404 Not Found).`
          );
        } else if (result.status === 403) {
          setError('تم رفض الوصول من خادم الفحص (403 Forbidden).');
        } else if (result.status === 429) {
          setError(
            `تم تجاوز حد الطلبات المسموح به في ${activeProviderLabel}، يرجى الانتظار قليلاً (429).`
          );
        } else if (result.errorCode === 'PROVIDER_UNAVAILABLE' || result.status >= 500) {
          setError(
            `المزوّدات متعطلة مؤقتاً (${result.status || 503}) · هذا خلل مؤقت في الخدمة وليس دليلاً على عدم وجود الحساب.`
          );
        } else {
          setError(
            `تعذّر جلب بيانات الحساب من مزود ${activeProviderLabel}.`
          );
        }
      } else {
        const fetchedProfile = result.profile;
        setProfile(fetchedProfile);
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

        setRecentChecks((prev) =>
          [
            {
              id: `${fetchedProfile.uid}-${Date.now()}`,
              uid: fetchedProfile.uid,
              region: fetchedProfile.region,
              nickname: fetchedProfile.nickname,
              level: fetchedProfile.level ?? 0,
              checkedAt: fetchedProfile.checkedAt,
            },
            ...prev.filter((item) => item.uid !== fetchedProfile.uid),
          ].slice(0, 4)
        );
      }
    } catch {
      setProgress({ stage: 'error', percent: 0 });
      setError(
        'خطأ في الشبكة أثناء الاتصال بخادم فحص UID · Network error contacting UID checker.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialUid && /^\d{6,12}$/.test(initialUid)) {
      setUid(initialUid);
    }
  }, [initialUid]);

  const handleToggleLikesDrawer = () => {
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
        onProgress: setLikesProgress,
      });

      if (!outcome.ok || !outcome.result) {
        if (typeof outcome.retryAfterSec === 'number' && outcome.retryAfterSec > 0) {
          setLikesRetryAfterSec(outcome.retryAfterSec);
        }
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
              ? `تعذّر تنفيذ طلب زيادة الإعجابات (${outcome.status || 'Network'}).`
              : `Failed to execute Free Fire Likes request (${outcome.status || 'Network'}).`)
        );
      } else {
        setLikesResult(outcome.result);
        const verifiedAfter = outcome.result.likesAfter;
        if (typeof verifiedAfter === 'number' && Number.isFinite(verifiedAfter)) {
          setProfile((prev) => (prev ? { ...prev, likes: verifiedAfter } : prev));
        }
      }
    } catch {
      setLikesProgress({ stage: 'error', percent: 0 });
      setLikesError(
        lang === 'ar'
          ? 'تعذّر الاتصال بخادم زيادة الإعجابات. يرجى المحاولة لاحقاً.'
          : 'Network error contacting Free Fire Likes server.'
      );
    } finally {
      submittingLikesRef.current = false;
      setLikesLoading(false);
    }
  };

  const defaultBannerSrc = '/assets/aistudio/1797592627903_d8ac7841.jpg';
  const resolvedBannerSrc =
    profile?.bannerUrl && !bannerImgError
      ? apiUrl(profile.bannerUrl)
      : defaultBannerSrc;

  return (
    <section id="checker" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
              01. LIVE ACCOUNT CHECKER · {activeProviderLabel.toUpperCase()}
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Free Fire Account Information Checker
            </h2>
          </div>
          <div className="flex flex-col items-start md:items-end gap-2">
            <p className="max-w-md text-sm text-[#94A3B8]">
              Connected via <span className="text-[#F8FAFC] font-semibold">{activeProviderLabel}</span> on our secure backend with intelligent caching. No password or OTP is required, and no data is ever fabricated.
            </p>
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-2 text-xs font-mono-tabular text-[#D4AF37]">
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>
                Free Fire Wallet:{' '}
                <strong>
                  {currentUser ? `${currentUser.ffPoints ?? 0} pts` : 'Sign in'}
                </strong>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 min-w-0 rounded-2xl krypton-surface p-4 sm:p-8 flex flex-col justify-between gap-6">
            {sectionDisabled && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    قسم فحص Free Fire متوقف مؤقتاً من الإدارة
                  </div>
                  <p className="text-amber-100/85">
                    تم إيقاف هذا القسم مؤقتاً من إعدادات المشرف.
                  </p>
                </div>
              </div>
            )}

            {!apiConfigured && !sectionDisabled && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    خدمة فحص {activeProviderLabel} متوقفة مؤقتاً من الإدارة
                  </div>
                  <p className="text-amber-100/85">
                    لا يعرض النظام أي نتائج وهمية عند إيقاف المزوّد. يرجى المحاولة لاحقاً.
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
                    Free Fire Player UID
                  </label>
                  <input
                    id="ff-uid-input"
                    type="text"
                    inputMode="numeric"
                    value={uid}
                    onChange={(e) => setUid(e.target.value.replace(/[^\d]/g, ''))}
                    placeholder="Enter 6-12 digit UID"
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#171717] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#D4AF37] focus:outline-none transition-colors"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="ff-region-select"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    Supported Region
                  </label>
                  <select
                    id="ff-region-select"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as CheckerRegion)}
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none transition-colors"
                  >
                    {activeRegions.map((code) => (
                      <option key={code} value={code}>
                        {REGION_LABELS[code] || code}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={loading || sectionDisabled}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#171717] hover:bg-[#E5C158] active:scale-[0.98] disabled:opacity-60 transition-all min-h-[46px] cursor-pointer whitespace-nowrap shadow-md shadow-[#D4AF37]/15"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    <span>{loading ? 'Checking' : 'Inspect UID'}</span>
                  </button>
                </div>
              </div>

              <AccountCheckProgressBar
                game="freefire"
                stage={progress.stage}
                percent={progress.percent}
                lang={lang}
                providerLabel={activeProviderLabel}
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

            {/* Real Free Fire Profile Output */}
            {profile ? (
              <div
                data-testid="account-checker-result"
                className="rounded-xl border border-white/15 bg-[#171717]/95 overflow-hidden shadow-xl"
              >
                {/* Banner + Player Identity */}
                <div className="relative min-h-[176px] sm:min-h-[196px] w-full overflow-hidden border-b border-white/10 bg-[#1F1F1F] flex flex-col justify-between gap-4 p-4 sm:p-6">
                  <img
                    src={resolvedBannerSrc}
                    alt={`${profile.nickname} banner`}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgError(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/60 to-[#171717]/30" />

                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
                      <span className="rounded-lg border border-white/15 bg-[#171717]/85 px-2.5 py-1 text-[#D4AF37] backdrop-blur-sm">
                        {profile.providerName}
                        {profile.supplementaryEnriched ? ' + NexFF' : ''}
                      </span>
                      {profile.releaseVersion && (
                        <span className="rounded-lg border border-white/10 bg-[#171717]/85 px-2.5 py-1 text-[#F5F1E6] backdrop-blur-sm">
                          {profile.releaseVersion}
                          {profile.seasonId ? ` · S${profile.seasonId}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(profile.accountRegion || profile.regionName) && (
                        <span className="rounded-lg border border-white/15 bg-[#171717]/85 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-[#F5F1E6] backdrop-blur-sm">
                          {profile.regionFlag ? `${profile.regionFlag} ` : ''}
                          {profile.regionName
                            ? `${profile.regionName} (${profile.accountRegion || profile.region})`
                            : `Region: ${profile.accountRegion}`}
                        </span>
                      )}
                      {typeof profile.primeLevel === 'number' && (
                        <span className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/85 px-2.5 py-1 text-[11px] font-mono-tabular text-[#D4AF37] backdrop-blur-sm">
                          Prime Lv.{profile.primeLevel}
                        </span>
                      )}
                      {profile.cached && (
                        <span className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/85 px-2.5 py-1 text-[11px] font-mono-tabular text-[#D4AF37] backdrop-blur-sm">
                          Cached
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        src={profile.avatarUrl}
                        name={profile.nickname}
                        size="lg"
                        shape="rounded"
                        className="border-white/25 bg-[#1F1F1F]"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8] truncate">
                          الاسم / Player Name · UID {profile.uid}
                        </div>
                        <h3 className="font-display text-lg sm:text-2xl font-bold text-[#F8FAFC] leading-tight break-words">
                          {profile.nickname}
                        </h3>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 shrink-0">
                      {onOpenDnaCard && dnaEnabled && (
                        <button
                          type="button"
                          onClick={() => onOpenDnaCard(profile)}
                          className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-4 py-2 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#171717] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer backdrop-blur-sm shadow-md"
                        >
                          <Dna className="h-3.5 w-3.5 shrink-0" />
                          <span>إنشاء بطاقة KRYPTON DNA ({dnaCardCost} نقاط)</span>
                        </button>
                      )}

                      {/* Single Free Fire Likes Boost Button inside Checker */}
                      <button
                        type="button"
                        data-testid="checker-likes-boost-btn"
                        aria-expanded={likesDrawerOpen}
                        aria-controls="ff-likes-inline-panel"
                        onClick={handleToggleLikesDrawer}
                        className={`w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer shadow-md ${
                          likesDrawerOpen
                            ? 'bg-[#D4AF37] text-[#171717] border border-[#D4AF37]'
                            : 'border border-rose-400/50 bg-rose-500/15 text-[#F8FAFC] hover:bg-rose-500/25 hover:border-rose-400 backdrop-blur-sm'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 shrink-0 ${
                            likesDrawerOpen ? 'text-[#171717] fill-[#171717]' : 'text-rose-400 fill-rose-400'
                          }`}
                        />
                        <span>زيادة الإعجابات</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Inline Free Fire Likes Panel (25 / 50 / 100) */}
                {likesDrawerOpen && (
                  <div
                    id="ff-likes-inline-panel"
                    data-testid="ff-likes-inline-panel"
                    className="border-b border-[#D4AF37]/30 bg-[#1F1F1F]/95 p-4 sm:p-6 space-y-4"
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
                        className="rounded-lg border border-white/10 bg-[#171717] p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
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
                                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F8FAFC] shadow-sm shadow-[#D4AF37]/20'
                                    : 'border-white/15 bg-[#171717] text-[#94A3B8] hover:border-white/30 hover:text-[#F8FAFC]'
                                }`}
                              >
                                <div className="font-mono-tabular text-base font-extrabold text-[#D4AF37]">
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
                          <Globe className="h-3 w-3 text-[#D4AF37]" />
                          <span>{lang === 'ar' ? 'السيرفر' : 'Region'}</span>
                        </label>
                        <select
                          id="checker-likes-region"
                          value={likesRegion}
                          disabled={likesLoading}
                          onChange={(e) => setLikesRegion(e.target.value as ApiRegionCode)}
                          className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#171717] px-3 py-2 text-xs text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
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
                          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-xs font-extrabold text-[#171717] hover:bg-[#E5C158] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer shadow-md"
                        >
                          {likesLoading ? (
                            <>
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>{lang === 'ar' ? 'جاري التنفيذ...' : 'Sending...'}</span>
                            </>
                          ) : (
                            <>
                              <Heart className="h-4 w-4 fill-[#171717]" />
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
                      providerLabel={publicConfig?.likesProviderName || 'KRYPTON Likes API'}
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
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular text-[#F5F1E6]">
                            <Server className="h-3 w-3 text-[#D4AF37]" />
                            {likesResult.providerName} · {likesResult.latencyMs}ms
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="rounded-lg border border-white/10 bg-[#171717]/80 p-2.5">
                            <div className="text-[10px] text-[#94A3B8]">
                              {lang === 'ar' ? 'الإعجابات قبل' : 'Before'}
                            </div>
                            <div className="font-mono-tabular font-bold text-[#F8FAFC] mt-0.5">
                              {typeof likesResult.likesBefore === 'number'
                                ? likesResult.likesBefore.toLocaleString()
                                : '—'}
                            </div>
                          </div>
                          <div className="rounded-lg border border-[#D4AF37]/30 bg-[#171717]/80 p-2.5">
                            <div className="text-[10px] text-[#D4AF37]">
                              {lang === 'ar' ? 'تمت الإضافة' : 'Added'}
                            </div>
                            <div className="font-mono-tabular font-bold text-[#D4AF37] mt-0.5">
                              +{likesResult.likesAdded.toLocaleString()}
                            </div>
                          </div>
                          <div className="rounded-lg border border-emerald-400/30 bg-[#171717]/80 p-2.5">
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
                )}

                {/* Real Account Details Grid */}
                <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {/* Level */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>المستوى / Level</span>
                    </div>
                    <div className="font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                      {typeof profile.level === 'number' && profile.level > 0
                        ? `Lv. ${profile.level}`
                        : 'غير متاح'}
                    </div>
                    {typeof profile.exp === 'number' && (
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                        EXP: {profile.exp.toLocaleString()}
                      </div>
                    )}
                  </div>

                  {/* Likes & Valuation */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Heart className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>الإعجابات / Likes</span>
                    </div>
                    <div className="font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                      {typeof profile.likes === 'number' && profile.likes >= 0
                        ? profile.likes.toLocaleString()
                        : 'غير متاح'}
                    </div>
                    {(typeof profile.diamondCost === 'number' || profile.valuation?.rarityTier) && (
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8] flex items-center gap-1.5">
                        <Gem className="h-3 w-3 text-[#D4AF37] shrink-0" />
                        <span>
                          {typeof profile.diamondCost === 'number'
                            ? `${profile.diamondCost.toLocaleString()} Diamonds`
                            : ''}
                          {typeof profile.diamondCost === 'number' && profile.valuation?.rarityTier
                            ? ' · '
                            : ''}
                          {profile.valuation?.rarityTier || ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Ranks (BR & CS) */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-amber-300" />
                      <span>الرتبة / Rank</span>
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#F8FAFC] space-y-0.5">
                      <div>
                        BR:{' '}
                        {profile.brRank
                          ? `#${profile.brRank}${
                              typeof profile.brPoints === 'number'
                                ? ` (${profile.brPoints.toLocaleString()} pts)`
                                : ''
                            }`
                          : 'غير متاح'}
                        {profile.brMaxRank ? ` · Max #${profile.brMaxRank}` : ''}
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        CS:{' '}
                        {profile.csRank
                          ? `#${profile.csRank}${
                              typeof profile.csStars === 'number'
                                ? ` (${profile.csStars} pts)`
                                : ''
                            }`
                          : 'غير متاح'}
                        {profile.csMaxRank ? ` · Max #${profile.csMaxRank}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Guild / Clan */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#F5F1E6]" />
                      <span>النقابة / Guild</span>
                    </div>
                    <div className="text-sm font-bold text-[#F8FAFC] truncate">
                      {profile.guildName || 'بدون نقابة / غير متاح'}
                    </div>
                    {profile.guildName && (
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                        {typeof profile.guildLevel === 'number'
                          ? `Lv.${profile.guildLevel}`
                          : ''}
                        {typeof profile.guildMembers === 'number'
                          ? ` · ${profile.guildMembers}${
                              typeof profile.guildCapacity === 'number'
                                ? `/${profile.guildCapacity}`
                                : ''
                            } members`
                          : ''}
                        {profile.guildId ? ` · ID ${profile.guildId}` : ''}
                      </div>
                    )}
                  </div>

                  {/* Account Created Date + Booyah Pass */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span>تاريخ الإنشاء / Created</span>
                    </div>
                    <div className="font-mono-tabular text-sm font-bold text-[#F8FAFC]">
                      {formatDateReadable(profile.accountCreatedAt)}
                    </div>
                    {profile.lastLogin && (
                      <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                        Last Login: {formatDateReadable(profile.lastLogin)}
                      </div>
                    )}
                    {(profile.hasBooyahPass !== undefined || typeof profile.booyahPassBadges === 'number') && (
                      <div className="text-[11px] font-mono-tabular text-[#D4AF37] flex items-center gap-1">
                        <Crown className="h-3 w-3 shrink-0" />
                        <span>
                          {profile.hasBooyahPass ? 'Booyah Pass Active' : 'Free Pass'}
                          {typeof profile.booyahPassBadges === 'number'
                            ? ` · ${profile.booyahPassBadges} BP Badges`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Ban & Credit Status */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1 hover:border-[#D4AF37]/35 transition-colors">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-[#F5F1E6]" />
                      <span>حالة الحساب / Credit & Status</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        profile.banStatus === 'Banned'
                          ? 'text-red-400'
                          : profile.banStatus === 'Clean'
                          ? 'text-[#D4AF37]'
                          : 'text-amber-300'
                      }`}
                    >
                      {profile.banStatus === 'Banned' ? (
                        <>
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>محظور (Banned)</span>
                        </>
                      ) : profile.banStatus === 'Clean' ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>سليم / نشط (Clean)</span>
                        </>
                      ) : (
                        <>
                          <Shield className="h-4 w-4 shrink-0" />
                          <span>
                            {typeof profile.creditScore === 'number'
                              ? `Credit Score: ${profile.creditScore}`
                              : 'غير متاح من المزوّد'}
                          </span>
                        </>
                      )}
                    </div>
                    {typeof profile.creditScore === 'number' &&
                      (profile.banStatus === 'Clean' || profile.banStatus === 'Banned') && (
                        <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                          Credit Score: {profile.creditScore}
                        </div>
                      )}
                    {profile.banNote && (
                      <div className="text-[11px] text-[#94A3B8] leading-snug">
                        {profile.banNote}
                      </div>
                    )}
                  </div>
                </div>

                {profile.signature && (
                  <div className="px-4 sm:px-6 pb-4 text-xs text-[#94A3B8] border-t border-white/5 pt-3">
                    <span className="text-[#F8FAFC] font-semibold">Bio:</span>{' '}
                    {profile.signature}
                  </div>
                )}

                {(profile.characterName ||
                  profile.characterId ||
                  (profile.equippedSkills && profile.equippedSkills.length > 0) ||
                  profile.petName ||
                  profile.petId) && (
                  <div className="px-4 sm:px-6 py-3.5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {(profile.characterName ||
                      profile.characterId ||
                      (profile.equippedSkills && profile.equippedSkills.length > 0)) && (
                      <div className="rounded-lg border border-white/10 bg-[#171717] p-3 space-y-1.5">
                        <span className="text-[#94A3B8] inline-flex items-center gap-1.5">
                          <Swords className="h-3.5 w-3.5 text-[#D4AF37]" />
                          <span>الشخصية والمهارات / Character & Skills</span>
                        </span>
                        <div className="font-bold text-[#F8FAFC]">
                          {profile.characterName ||
                            (profile.characterId ? `Character #${profile.characterId}` : 'غير محدد')}
                        </div>
                        {profile.equippedSkills && profile.equippedSkills.length > 0 && (
                          <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                            Skills IDs: {profile.equippedSkills.join(' · ')}
                          </div>
                        )}
                      </div>
                    )}
                    {(profile.petName || profile.petId) && (
                      <div className="rounded-lg border border-white/10 bg-[#171717] p-3 space-y-1.5">
                        <span className="text-[#94A3B8] block">
                          الأليف / Pet · Lv.{profile.petLevel ?? 1}
                        </span>
                        <div className="font-bold text-[#F8FAFC]">
                          {profile.petName || `Pet #${profile.petId}`}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[#94A3B8]">
                          {[
                            profile.petId ? `ID: ${profile.petId}` : null,
                            typeof profile.petExp === 'number'
                              ? `EXP: ${profile.petExp.toLocaleString()}`
                              : null,
                            profile.petSkinId ? `Skin: ${profile.petSkinId}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {((profile.badges && profile.badges.length > 0) ||
                  (profile.decorations && profile.decorations.length > 0)) && (
                  <div className="px-4 sm:px-6 pb-4 border-t border-white/10 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#F5F1E6] uppercase tracking-wider">
                      <span className="inline-flex items-center gap-1.5">
                        <Layers className="h-3.5 w-3.5 text-[#D4AF37]" />
                        <span>الشارات وزينة الملف / Badges & Profile Decorations</span>
                      </span>
                      <span className="text-[11px] text-[#94A3B8] font-mono-tabular">
                        {(profile.badges?.length || 0) + (profile.decorations?.length || 0)} عناصر
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {[
                        ...(profile.decorations || []).map((d, idx) => ({
                          key: `deco-${d.id}-${idx}`,
                          id: d.id,
                          name: d.name,
                          category: d.category,
                          rarity: d.rarity,
                          imageUrl: d.imageUrl,
                        })),
                        ...(profile.badges || []).map((b, idx) => ({
                          key: `badge-${b.id}-${idx}`,
                          id: b.id,
                          name: b.name,
                          category: 'Badge',
                          rarity: b.rarity,
                          imageUrl: b.imageUrl,
                        })),
                      ].map((entry) => {
                        const showImg = Boolean(entry.imageUrl) && !brokenAssetKeys[entry.key];
                        return (
                          <div
                            key={entry.key}
                            className="rounded-xl border border-white/10 bg-[#171717] p-2.5 flex items-center gap-2.5"
                          >
                            {showImg ? (
                              <img
                                src={entry.imageUrl}
                                alt={entry.name}
                                className="h-10 w-10 object-contain rounded-lg bg-black/40 p-1 shrink-0 border border-white/5"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenAssetKeys((prev) => ({ ...prev, [entry.key]: true }))
                                }
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-lg bg-white/5 flex items-center justify-center text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                                {entry.category.slice(0, 4)}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[#F8FAFC] truncate">
                                {entry.name}
                              </div>
                              <div className="text-[10px] text-[#94A3B8] truncate">
                                {entry.rarity ? `${entry.rarity} · ` : ''}
                                {entry.category}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {profile.equippedItems && profile.equippedItems.length > 0 && (
                  <div className="px-4 sm:px-6 pb-4 border-t border-white/10 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                      <span>العناصر والأزياء المجهزة / Equipped Outfits & Weapons</span>
                      <span className="text-[11px] text-[#F5F1E6] font-mono-tabular">
                        {profile.equippedItems.length} عناصر
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {profile.equippedItems.map((item, i) => {
                        const assetKey = `item-${item.id || i}`;
                        const showItemImg = Boolean(item.imageUrl) && !brokenAssetKeys[assetKey];
                        return (
                          <div
                            key={assetKey}
                            className="rounded-xl border border-white/10 bg-[#171717] hover:border-[#D4AF37]/50 p-2.5 flex items-center gap-2.5 transition-colors"
                          >
                            {showItemImg ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name || item.category || 'Item'}
                                className="h-11 w-11 object-contain rounded-lg bg-black/40 p-1 shrink-0 border border-white/5"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenAssetKeys((prev) => ({ ...prev, [assetKey]: true }))
                                }
                              />
                            ) : (
                              <div className="h-11 w-11 rounded-lg bg-white/5 flex items-center justify-center text-[10px] font-mono-tabular text-[#94A3B8] shrink-0">
                                ID
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[#FFFFFF] truncate">
                                {item.name || item.category || `Item #${i + 1}`}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {item.rarity && (
                                  <span className="text-[10px] text-[#D4AF37] font-medium">
                                    {item.rarity}
                                  </span>
                                )}
                                <span className="text-[10px] text-[#94A3B8] truncate">
                                  {item.rarity ? `· ${item.category}` : item.category}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : loading ? (
              <div
                data-testid="account-checker-skeleton"
                className="rounded-xl border border-white/10 bg-[#171717]/90 overflow-hidden animate-pulse"
              >
                <div className="h-44 bg-[#1F1F1F] border-b border-white/10 p-6 flex items-end justify-between">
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
                    <div key={idx} className="h-20 rounded-xl border border-white/5 bg-[#1F1F1F]" />
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#171717]/70 p-6 text-xs sm:text-sm text-[#94A3B8] text-center">
                أدخل معرف حساب Free Fire واضغط على{' '}
                <strong className="text-[#F8FAFC]">Inspect UID</strong> لجلب
                البيانات الحقيقية والصور مباشرة من{' '}
                <strong className="text-[#D4AF37]">{activeProviderLabel}</strong>.
              </div>
            )}
          </div>

          {/* Right: Official Free Fire Character Artwork + Real Recent Lookups */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#1F1F1F] min-h-[300px] lg:flex-1">
              {!charImgError ? (
                <div className="relative h-full w-full min-h-[300px] flex items-end justify-center bg-[#171717]">
                  <img
                    src="/assets/freefire/ff_chars_bg.jpg"
                    alt="Official Garena Free Fire Backdrop"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-55"
                  />
                  <img
                    src="/assets/freefire/ff_char_1.png"
                    alt="Official Garena Free Fire Character"
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() => setCharImgError(true)}
                    className="relative z-10 h-72 sm:h-80 w-auto object-contain drop-shadow-2xl"
                  />
                </div>
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#1F1F1F] to-[#171717] flex items-center justify-center p-6 text-center text-sm text-[#94A3B8]">
                  Free Fire Operative Profile
                </div>
              )}
              <div className="absolute inset-0 z-20 bg-gradient-to-t from-[#171717] via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-0 inset-x-0 z-30 p-5 flex items-center gap-3">
                <img
                  src="/assets/freefire/ff_app_icon.png"
                  alt="Garena Free Fire official icon"
                  decoding="async"
                  className="h-11 w-11 rounded-xl border border-[#D4AF37]/45 object-cover shrink-0 shadow-lg"
                />
                <div className="min-w-0">
                  <div className="text-xs text-[#F5F1E6]">
                    {activeProviderLabel.toUpperCase()} · REAL-TIME DIAGNOSTICS
                  </div>
                  <div className="mt-0.5 text-base font-bold text-[#F8FAFC] truncate">
                    Live Keyless UID Verification
                  </div>
                </div>
              </div>
            </div>

            {recentChecks.length > 0 && (
              <div className="rounded-2xl krypton-surface p-5 space-y-3">
                <div className="text-xs font-semibold text-[#94A3B8]">
                  Verified Recent Lookups
                </div>
                <div className="divide-y divide-white/10">
                  {recentChecks.slice(0, 4).map((item) => {
                    const normalizedItemRegion = String(item.region || '').toUpperCase() as ApiRegionCode;
                    const resolvedRegion: ApiRegionCode = activeRegions.includes(
                      normalizedItemRegion
                    )
                      ? normalizedItemRegion
                      : 'AUTO';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setUid(item.uid);
                          setRegion(resolvedRegion);
                          void runCheck(item.uid, resolvedRegion);
                        }}
                        className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#D4AF37] transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-medium text-[#F8FAFC]">
                            {item.nickname}
                          </div>
                          <div className="text-xs text-[#94A3B8] font-mono-tabular">
                            {item.uid} · {resolvedRegion}
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular text-[#D4AF37]">
                          {item.level > 0 ? `Lv.${item.level}` : 'غير متاح'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
