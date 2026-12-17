import {
  AlertTriangle,
  Award,
  Calendar,
  CheckCircle2,
  Coins,
  Dna,
  Heart,
  Loader2,
  Search,
  Shield,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiUrl } from '../lib/api.ts';
import { streamAccountCheck, type CheckProgressState } from '../lib/checkStream.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  NFTOKEN_SUPPORTED_REGIONS,
  type AccountCheckLog,
  type ApiRegionCode,
  type AuthUser,
  type CheckerRegion,
  type FreeFireAccountProfile,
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
  const activeProviderLabel = publicConfig?.activeProviderName || 'NFTOKEN API';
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

  useEffect(() => {
    if (!activeRegions.includes(region) && activeRegions[0]) {
      setRegion(activeRegions[0]);
    }
  }, [activeRegions, region]);

  const runCheck = async (targetUid: string, targetRegion: ApiRegionCode) => {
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
          setError(result.error);
        } else if (result.status === 403) {
          setError('تم رفض الوصول من خادم الفحص (403 Forbidden).');
        } else if (result.status === 404) {
          setError(
            `لم يتم العثور على الحساب لهذا الـ UID في ${activeProviderLabel} (404 Not Found).`
          );
        } else if (result.status === 429) {
          setError(
            `تم تجاوز حد الطلبات المسموح به في ${activeProviderLabel}، يرجى الانتظار قليلاً (429).`
          );
        } else if (result.status >= 500) {
          setError(
            `خطأ من خادم ${activeProviderLabel} (${result.status}) · يرجى المحاولة بعد لحظات.`
          );
        } else {
          setError(
            `تعذّر جلب بيانات الحساب من مزود ${activeProviderLabel}.`
          );
        }
      } else {
        const fetchedProfile = result.profile;
        setProfile(fetchedProfile);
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

  const defaultBannerSrc = '/assets/freefire/ff_hero_bg.jpg';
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
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#171717] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#D4AF37] focus:outline-none"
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
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#171717] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#D4AF37] focus:outline-none"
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
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-3 text-sm font-bold text-[#171717] hover:bg-[#E5C158] disabled:opacity-60 transition-colors min-h-[46px] cursor-pointer whitespace-nowrap"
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

            {/* Real NFTOKEN API Profile Output */}
            {profile ? (
              <div
                data-testid="account-checker-result"
                className="rounded-xl border border-white/10 bg-[#171717]/90 overflow-hidden"
              >
                {/* Banner + Player Identity (flex layout avoids mobile absolute overlap) */}
                <div className="relative min-h-[176px] sm:min-h-[196px] w-full overflow-hidden border-b border-white/10 bg-[#1F1F1F] flex flex-col justify-between gap-4 p-4 sm:p-6">
                  <img
                    src={resolvedBannerSrc}
                    alt={`${profile.nickname} banner`}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgError(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/55 to-[#171717]/25" />

                  <div className="relative z-10 flex flex-wrap items-center justify-end gap-2">
                    {profile.accountRegion && (
                      <span className="rounded-lg border border-white/15 bg-[#171717]/80 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-[#F5F1E6] backdrop-blur-sm">
                        Region: {profile.accountRegion}
                      </span>
                    )}
                    {profile.cached && (
                      <span className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/80 px-2.5 py-1 text-[11px] font-mono-tabular text-[#D4AF37] backdrop-blur-sm">
                        Cached (5m)
                      </span>
                    )}
                  </div>

                  <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        src={profile.avatarUrl}
                        name={profile.nickname}
                        size="lg"
                        shape="rounded"
                        className="border-white/20 bg-[#1F1F1F]"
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

                    {onOpenDnaCard && dnaEnabled && (
                      <button
                        type="button"
                        onClick={() => onOpenDnaCard(profile)}
                        className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-4 py-2 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#171717] transition-all whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm shadow-md"
                      >
                        <Dna className="h-3.5 w-3.5" />
                        <span>إنشاء بطاقة KRYPTON DNA ({dnaCardCost} نقاط)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Real Account Details Grid */}
                <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {/* Level */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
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

                  {/* Likes */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Heart className="h-3.5 w-3.5 text-[#9333EA]" />
                      <span>الإعجابات / Likes</span>
                    </div>
                    <div className="font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                      {typeof profile.likes === 'number' && profile.likes >= 0
                        ? profile.likes.toLocaleString()
                        : 'غير متاح'}
                    </div>
                  </div>

                  {/* Ranks (BR & CS) */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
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
                      </div>
                      <div className="text-xs text-[#94A3B8]">
                        CS:{' '}
                        {profile.csRank
                          ? `#${profile.csRank}${
                              typeof profile.csStars === 'number'
                                ? ` (${profile.csStars} ★)`
                                : ''
                            }`
                          : 'غير متاح'}
                      </div>
                    </div>
                  </div>

                  {/* Guild / Clan */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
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
                        {typeof profile.guildMembers === 'number' &&
                        typeof profile.guildCapacity === 'number'
                          ? ` · ${profile.guildMembers}/${profile.guildCapacity} members`
                          : ''}
                      </div>
                    )}
                  </div>

                  {/* Account Created Date */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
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
                  </div>

                  {/* Ban Status */}
                  <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-[#F5F1E6]" />
                      <span>حالة الحظر / Ban Status</span>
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
                          <span>غير متاح من المزوّد</span>
                        </>
                      )}
                    </div>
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

                {(profile.characterName || profile.petName) && (
                  <div className="px-4 sm:px-6 py-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {profile.characterName && (
                      <div className="rounded-lg border border-white/10 bg-[#171717] p-3">
                        <span className="text-[#94A3B8] block mb-0.5">الشخصية المفضلة / Character</span>
                        <span className="font-bold text-[#F8FAFC]">{profile.characterName}</span>
                      </div>
                    )}
                    {profile.petName && (
                      <div className="rounded-lg border border-white/10 bg-[#171717] p-3">
                        <span className="text-[#94A3B8] block mb-0.5">الأليف / Pet (Lv.{profile.petLevel ?? 1})</span>
                        <span className="font-bold text-[#F8FAFC]">{profile.petName}</span>
                      </div>
                    )}
                  </div>
                )}

                {profile.equippedItems && profile.equippedItems.length > 0 && (
                  <div className="px-4 sm:px-6 pb-4 border-t border-white/10 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[#D4AF37] uppercase tracking-wider">
                      <span>العناصر والأزياء المجهزة / Equipped Items & Outfits</span>
                      <span className="text-[11px] text-[#F5F1E6] font-mono-tabular">
                        {profile.equippedItems.length} عناصر
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                      {profile.equippedItems.map((item, i) => (
                        <div
                          key={item.id || i}
                          className="rounded-xl border border-white/10 bg-[#171717] hover:border-[#D4AF37]/50 p-2.5 flex items-center gap-2.5 transition-colors"
                        >
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name || item.category || 'Item'}
                              className="h-11 w-11 object-contain rounded-lg bg-black/40 p-1 shrink-0 border border-white/5"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-lg bg-white/5 flex items-center justify-center text-[10px] text-[#94A3B8] shrink-0">
                              Item
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-[#FFFFFF] truncate">
                              {item.name || item.category || `Item #${i + 1}`}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[10px] text-[#D4AF37] font-medium">
                                {item.rarity || 'عادي'}
                              </span>
                              <span className="text-[10px] text-[#94A3B8] truncate">
                                · {item.category}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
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
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-55"
                  />
                  <img
                    src="/assets/freefire/ff_char_1.png"
                    alt="Official Garena Free Fire Character"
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
                    const resolvedRegion: CheckerRegion =
                      item.region === 'IND' || item.region === 'BD'
                        ? item.region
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
