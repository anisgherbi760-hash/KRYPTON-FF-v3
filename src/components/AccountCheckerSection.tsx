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
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import {
  NFTOKEN_SUPPORTED_REGIONS,
  type AccountCheckLog,
  type ApiRegionCode,
  type AuthUser,
  type CheckerRegion,
  type FreeFireAccountProfile,
  type PublicAppConfig,
} from '../types/krypton.ts';
import {
  TurnstileWidget,
  type CaptchaPayload,
} from './TurnstileWidget.tsx';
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
  const [captcha, setCaptcha] = useState<CaptchaPayload>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);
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
      setError(
        'أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID.'
      );
      return;
    }
    const captchaRequired = publicConfig?.humanVerificationEnabled !== false;
    const hasCaptcha = Boolean(captcha.turnstileToken || captcha.challengeProof);
    if (captchaRequired && !hasCaptcha) {
      setError(
        'أكمل التحقق البشري (Cloudflare Turnstile) أولاً · Complete the human verification first.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setProfile(null);
    setCharImgError(false);
    setBannerImgError(false);
    try {
      const res = await fetch(apiUrl('/api/freefire/check-account'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: cleanUid,
          region: targetRegion,
          ...captcha,
        }),
      });
      const parsed = await readJsonSafe<{
        profile?: FreeFireAccountProfile;
        error?: string;
      }>(res);
      if (!parsed.ok || !parsed.data?.profile) {
        if (parsed.data?.error || parsed.error) {
          setError(parsed.data?.error || parsed.error || null);
        } else if (res.status === 403) {
          setError(
            'تعذّر التحقق البشري أو تم رفض الوصول (403 Forbidden).'
          );
        } else if (res.status === 404) {
          setError(
            `لم يتم العثور على الحساب لهذا الـ UID في ${activeProviderLabel} (404 Not Found).`
          );
        } else if (res.status === 429) {
          setError(
            `تم تجاوز حد الطلبات المسموح به في ${activeProviderLabel}، يرجى الانتظار قليلاً (429).`
          );
        } else if (res.status >= 500) {
          setError(
            `خطأ من خادم ${activeProviderLabel} (${res.status}) · يرجى المحاولة بعد لحظات.`
          );
        } else {
          setError(
            `تعذّر جلب بيانات الحساب من مزود ${activeProviderLabel}.`
          );
        }
      } else {
        const fetchedProfile = parsed.data.profile;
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
      setError(
        'خطأ في الشبكة أثناء الاتصال بخادم فحص UID · Network error contacting UID checker.'
      );
    } finally {
      setLoading(false);
      setCaptcha({});
      setCaptchaRefresh((n) => n + 1);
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
            <p className="text-xs font-semibold tracking-wider text-[#18B982]">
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
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#18B982]/35 bg-[#18B982]/10 px-3.5 py-2 text-xs font-mono-tabular text-[#18B982]">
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
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#18B982] focus:outline-none"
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
                    className="w-full min-h-[46px] rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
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
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#18B982] px-4 py-3 text-sm font-bold text-[#06090D] hover:bg-[#1fd195] disabled:opacity-60 transition-colors min-h-[46px] cursor-pointer whitespace-nowrap"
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

              <TurnstileWidget
                config={publicConfig ?? null}
                refreshSignal={captchaRefresh}
                action="uid_check"
                onChange={setCaptcha}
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
                className="rounded-xl border border-white/10 bg-[#06090D]/90 overflow-hidden"
              >
                {/* Banner + Player Identity (flex layout avoids mobile absolute overlap) */}
                <div className="relative min-h-[176px] sm:min-h-[196px] w-full overflow-hidden border-b border-white/10 bg-[#0B1117] flex flex-col justify-between gap-4 p-4 sm:p-6">
                  <img
                    src={resolvedBannerSrc}
                    alt={`${profile.nickname} banner`}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgError(true)}
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06090D] via-[#06090D]/55 to-[#06090D]/25" />

                  <div className="relative z-10 flex flex-wrap items-center justify-end gap-2">
                    {profile.accountRegion && (
                      <span className="rounded-lg border border-white/15 bg-[#06090D]/80 px-2.5 py-1 text-[11px] font-mono-tabular font-semibold text-[#22D3EE] backdrop-blur-sm">
                        Region: {profile.accountRegion}
                      </span>
                    )}
                    {profile.cached && (
                      <span className="rounded-lg border border-[#18B982]/35 bg-[#06090D]/80 px-2.5 py-1 text-[11px] font-mono-tabular text-[#18B982] backdrop-blur-sm">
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
                        className="border-white/20 bg-[#0B1117]"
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
                        className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-400 hover:text-[#06090D] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#18B982]" />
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#22D3EE]" />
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[#18B982]" />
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
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-[#22D3EE]" />
                      <span>حالة الحظر / Ban Status</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        profile.banStatus === 'Banned'
                          ? 'text-red-400'
                          : profile.banStatus === 'Clean'
                          ? 'text-[#18B982]'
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
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#06090D]/70 p-6 text-xs sm:text-sm text-[#94A3B8] text-center">
                أدخل معرف حساب Free Fire واضغط على{' '}
                <strong className="text-[#F8FAFC]">Inspect UID</strong> لجلب
                البيانات الحقيقية مباشرة من <strong className="text-[#18B982]">NFTOKEN API</strong>.
              </div>
            )}
          </div>

          {/* Right: Official Free Fire Character Artwork + Real Recent Lookups */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#111820] min-h-[300px] lg:flex-1">
              {!charImgError ? (
                <div className="relative h-full w-full min-h-[300px] flex items-end justify-center bg-[#06090D]">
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
                <div className="h-full w-full bg-gradient-to-br from-[#111820] to-[#06090D] flex items-center justify-center p-6 text-center text-sm text-[#94A3B8]">
                  Free Fire Operative Profile
                </div>
              )}
              <div className="absolute inset-0 z-20 bg-gradient-to-t from-[#06090D] via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-0 inset-x-0 z-30 p-5">
                <div className="text-xs text-[#22D3EE]">
                  NFTOKEN API · REAL-TIME DIAGNOSTICS
                </div>
                <div className="mt-1 text-base font-bold text-[#F8FAFC]">
                  Live Keyless UID Verification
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
                        className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#18B982] transition-colors cursor-pointer"
                      >
                        <div>
                          <div className="text-sm font-medium text-[#F8FAFC]">
                            {item.nickname}
                          </div>
                          <div className="text-xs text-[#94A3B8] font-mono-tabular">
                            {item.uid} · {resolvedRegion}
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular text-[#18B982]">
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
