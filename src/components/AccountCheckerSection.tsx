import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Gem,
  Heart,
  Loader2,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiUrl, readJsonSafe } from '../lib/api.ts';
import type {
  AccountCheckLog,
  FreeFireAccountProfile,
  PublicAppConfig,
  ServerRegion,
} from '../types/krypton.ts';
import {
  TurnstileWidget,
  type TurnstilePayload,
  type CaptchaPayload,
} from './TurnstileWidget.tsx';

interface AccountCheckerSectionProps {
  initialUid?: string;
  apiConfigured: boolean;
  publicConfig?: PublicAppConfig | null;
  onTopUpWithAccount: (uid: string, region: ServerRegion, nickname: string) => void;
}

const REGIONS: { code: ServerRegion; label: string }[] = [
  { code: 'ME', label: 'ME — Middle East & Algeria' },
  { code: 'EU', label: 'EU — Europe' },
  { code: 'BR', label: 'BR — Brazil' },
  { code: 'IND', label: 'IND — India' },
  { code: 'SG', label: 'SG — Singapore' },
  { code: 'ID', label: 'ID — Indonesia' },
  { code: 'TH', label: 'TH — Thailand' },
];

export function AccountCheckerSection({
  initialUid,
  apiConfigured,
  publicConfig,
  onTopUpWithAccount,
}: AccountCheckerSectionProps) {
  const [uid, setUid] = useState(initialUid || '');
  const [region, setRegion] = useState<ServerRegion>('ME');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<FreeFireAccountProfile | null>(null);
  const [recentChecks, setRecentChecks] = useState<AccountCheckLog[]>([]);
  const [captcha, setCaptcha] = useState<CaptchaPayload>({});
  const [captchaRefresh, setCaptchaRefresh] = useState(0);
  const [charImgError, setCharImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const runCheck = async (targetUid: string, targetRegion: ServerRegion) => {
    const cleanUid = targetUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setError(
        'أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID · Entrez un UID Free Fire valide (6 à 12 chiffres).'
      );
      return;
    }
    const hasCaptcha = Boolean(captcha.turnstileToken || captcha.challengeProof);
    if (!hasCaptcha) {
      setError(
        'أكمل التحقق البشري (Cloudflare Turnstile) أولاً · Complete the human verification first · Complétez la vérification humaine d’abord.'
      );
      return;
    }
    setLoading(true);
    setError(null);
    setProfile(null);
    setCharImgError(false);
    setBannerImgError(false);
    setAvatarImgError(false);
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
        if (res.status === 503) {
          setError(
            parsed.data?.error ||
              'خدمة فحص Free Fire API غير متوفرة حالياً · Free Fire API provider unavailable · Service API Free Fire indisponible.'
          );
        } else {
          setError(
            parsed.error ||
              parsed.data?.error ||
              'تعذّر جلب بيانات الحساب من مزود API · Unable to fetch account data · Impossible de récupérer les données du compte.'
          );
        }
      } else {
        const fetchedProfile = parsed.data.profile;
        setProfile(fetchedProfile);
        setRecentChecks((prev) => [
          {
            id: `${fetchedProfile.uid}-${Date.now()}`,
            uid: fetchedProfile.uid,
            region: fetchedProfile.region,
            nickname: fetchedProfile.nickname,
            level: fetchedProfile.level,
            checkedAt: fetchedProfile.checkedAt,
          },
          ...prev.filter((item) => item.uid !== fetchedProfile.uid),
        ].slice(0, 4));
      }
    } catch {
      setError(
        'خطأ في الشبكة أثناء الاتصال بخادم فحص UID · Network error contacting UID checker · Erreur réseau lors de la vérification UID.'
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

  const formatShortDate = (iso?: string) => {
    if (!iso) return undefined;
    try {
      return new Date(iso).toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return undefined;
    }
  };

  return (
    <section id="checker" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#18B982]">
              01. LIVE ACCOUNT CHECKER
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Free Fire Account Information Checker
            </h2>
          </div>
          <p className="max-w-md text-sm text-[#94A3B8]">
            Connected strictly to an authorized external Free Fire UID API. No game
            password or OTP is requested, and no simulated data is ever fabricated.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-8 rounded-2xl krypton-surface p-6 sm:p-8 flex flex-col justify-between gap-6">
            {!apiConfigured && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    مزود فحص Free Fire API غير مربوط حالياً · External Free Fire API Provider Unavailable · Fournisseur API Free Fire non configuré
                  </div>
                  <p className="text-amber-100/85">
                    لا يعرض النظام أي نتائج وهمية. اضبط <code className="font-mono-tabular">FREE_FIRE_API_URL</code> على الخادم لتفعيل الفحص المباشر (No mock data is ever fabricated / Aucune donnée fictive).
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
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-4 py-3 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-[#18B982] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label
                    htmlFor="ff-region-select"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    Server Region
                  </label>
                  <select
                    id="ff-region-select"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as ServerRegion)}
                    className="w-full rounded-xl border border-white/15 bg-[#06090D] px-3.5 py-3 text-sm text-[#F8FAFC] focus:border-[#18B982] focus:outline-none"
                  >
                    {REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={loading}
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

            {/* Real API Profile Output */}
            {profile ? (
              <div className="rounded-xl border border-white/10 bg-[#06090D]/90 p-5 sm:p-6 space-y-6">
                {profile.bannerUrl && !bannerImgError && (
                  <div className="rounded-lg overflow-hidden border border-white/10 max-h-36">
                    <img
                      src={apiUrl(profile.bannerUrl)}
                      alt={`${profile.nickname} banner`}
                      referrerPolicy="no-referrer"
                      onError={() => setBannerImgError(true)}
                      className="w-full h-32 object-cover"
                    />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
                  <div className="flex items-center gap-4">
                    {profile.avatarUrl && !avatarImgError && (
                      <img
                        src={apiUrl(profile.avatarUrl)}
                        alt={profile.nickname}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarImgError(true)}
                        className="h-14 w-14 rounded-xl border border-[#18B982]/40 object-cover bg-[#111820]"
                      />
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="font-mono-tabular">
                          UID {profile.uid}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Region {profile.accountRegion || profile.region}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            profile.banStatus === 'Banned'
                              ? 'text-red-400'
                              : profile.banStatus === 'Clean'
                              ? 'text-[#18B982]'
                              : 'text-amber-300'
                          }`}
                        >
                          {profile.banStatus === 'Banned' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : profile.banStatus === 'Clean' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Shield className="h-3.5 w-3.5" />
                          )}
                          Ban Status: {profile.banStatus}
                          {profile.banStatus === 'Banned' && profile.banPeriodDays
                            ? ` (${profile.banPeriodDays}d)`
                            : ''}
                        </span>
                      </div>
                      <h3 className="mt-1.5 font-display text-2xl font-bold text-[#F8FAFC]">
                        {profile.nickname}
                      </h3>
                      {profile.signature && (
                        <p className="mt-1 text-xs text-[#94A3B8]">
                          {profile.signature}
                        </p>
                      )}
                      {profile.banNote && (
                        <p className="mt-1 text-[11px] text-amber-200/80">
                          {profile.banNote}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onTopUpWithAccount(
                        profile.uid,
                        profile.region,
                        profile.nickname
                      )
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#18B982]/50 bg-[#18B982]/10 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#18B982] hover:bg-[#18B982] hover:text-[#06090D] transition-colors whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer"
                  >
                    <Gem className="h-4 w-4" />
                    <span>Top-Up This Account</span>
                  </button>
                </div>

                {/* Real API Key Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="space-y-1">
                    <div className="text-xs text-[#94A3B8]">Account Level</div>
                    <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                      Lv. {profile.level}
                    </div>
                    {profile.exp !== undefined && (
                      <div className="text-xs text-[#94A3B8] font-mono-tabular">
                        {profile.exp.toLocaleString()} EXP
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1">
                      <Heart className="h-3.5 w-3.5 text-[#9333EA]" />
                      Total Likes
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                      {profile.likes !== undefined
                        ? profile.likes.toLocaleString()
                        : '—'}
                    </div>
                    {(profile.accountCreatedAt || profile.accountCreatedYear) && (
                      <div className="text-xs text-[#94A3B8]">
                        Created{' '}
                        {formatShortDate(profile.accountCreatedAt) ||
                          profile.accountCreatedYear}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-[#18B982]" />
                      Battle Royale
                    </div>
                    <div className="text-base font-bold text-[#18B982]">
                      {profile.brRank || '—'}
                    </div>
                    {profile.brPoints !== undefined && (
                      <div className="text-xs text-[#94A3B8] font-mono-tabular">
                        {profile.brPoints.toLocaleString()} pts
                        {profile.brMaxRank ? ` · Max ${profile.brMaxRank}` : ''}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-[#22D3EE]" />
                      Clash Squad
                    </div>
                    <div className="text-base font-bold text-[#22D3EE]">
                      {profile.csRank || '—'}
                    </div>
                    {profile.csStars !== undefined && (
                      <div className="text-xs text-[#94A3B8] font-mono-tabular">
                        {profile.csStars} pts
                        {profile.csMaxRank ? ` · Max ${profile.csMaxRank}` : ''}
                      </div>
                    )}
                  </div>
                </div>

                {/* Secondary Details Row */}
                {(profile.guildName ||
                  profile.characterName ||
                  profile.petName ||
                  profile.booyahPassBadges !== undefined ||
                  profile.creditScore !== undefined ||
                  profile.lastLogin) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-white/10 text-xs">
                    <div>
                      <div className="text-[#94A3B8] inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        Guild / Clan
                      </div>
                      <div className="mt-1 font-semibold text-[#F8FAFC]">
                        {profile.guildName
                          ? `${profile.guildName}${
                              profile.guildLevel ? ` · Lv.${profile.guildLevel}` : ''
                            }${
                              profile.guildMembers !== undefined &&
                              profile.guildCapacity !== undefined
                                ? ` (${profile.guildMembers}/${profile.guildCapacity})`
                                : ''
                            }`
                          : 'No Guild'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#94A3B8]">Character & Pet</div>
                      <div className="mt-1 font-semibold text-[#F8FAFC]">
                        {profile.petName
                          ? `${profile.petName}${
                              profile.petLevel ? ` (Lv.${profile.petLevel})` : ''
                            }`
                          : profile.characterName || '—'}
                        {profile.creditScore !== undefined
                          ? ` · Credit ${profile.creditScore}`
                          : ''}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#94A3B8]">Booyah Pass & Activity</div>
                      <div className="mt-1 font-semibold text-[#F8FAFC]">
                        {profile.hasBooyahPass ? 'Active' : 'Standard'}
                        {profile.booyahPassBadges !== undefined
                          ? ` · ${profile.booyahPassBadges} Badges`
                          : ''}
                        {profile.lastLogin
                          ? ` · Last ${formatShortDate(profile.lastLogin)}`
                          : ''}
                      </div>
                    </div>
                  </div>
                )}

                {/* Optional GEX Career Stats Table or Explicit Upstream Notice */}
                {profile.brStats && profile.brStats.length > 0 ? (
                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-[#94A3B8]">
                      BR Career Statistics
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      {profile.brStats.map((st) => (
                        <div
                          key={st.mode}
                          className="rounded-lg border border-white/10 bg-[#111820] p-3 space-y-1"
                        >
                          <div className="font-bold uppercase text-[#22D3EE]">
                            {st.mode}
                          </div>
                          <div className="font-mono-tabular text-[#F8FAFC]">
                            {st.matches ?? 0} Matches · {st.wins ?? 0} Wins ·{' '}
                            {st.kills ?? 0} Kills
                          </div>
                          {st.kd !== undefined && (
                            <div className="text-[#94A3B8] font-mono-tabular">
                              K/D {st.kd} · Win {st.winRate ?? 0}%
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ) : profile.statsNote ? (
                  <div className="pt-3 border-t border-white/10 text-[11px] text-[#94A3B8]">
                    {profile.statsNote}
                  </div>
                ) : null}

                {/* Equipped Loadout Icons from GEX static catalog */}
                {profile.equippedItems && profile.equippedItems.length > 0 && (
                  <div className="pt-4 border-t border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-[#94A3B8]">
                      Equipped Cosmetics & Gear
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {profile.equippedItems.slice(0, 10).map((item) => (
                        <div
                          key={`${item.category}-${item.id}`}
                          title={`${item.category} #${item.id}`}
                          className="flex flex-col items-center rounded-lg border border-white/10 bg-[#111820] p-1.5 w-14"
                        >
                          <img
                            src={apiUrl(item.imageUrl)}
                            alt={item.category}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const parent = e.currentTarget.parentElement;
                              if (parent) parent.style.display = 'none';
                            }}
                            className="h-9 w-9 object-contain"
                          />
                          <span className="mt-1 text-[10px] text-[#94A3B8] truncate max-w-full">
                            {item.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#06090D]/70 p-6 text-xs sm:text-sm text-[#94A3B8] text-center">
                أدخل معرف حساب Free Fire واضغط على <strong className="text-[#F8FAFC]">Inspect UID</strong> لجلب المعلومات والبيانات الحقيقية من المزود الرسمي المربوط بالخادم.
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
                    src={
                      profile?.avatarUrl && !avatarImgError
                        ? apiUrl(profile.avatarUrl)
                        : '/assets/freefire/ff_char_1.png'
                    }
                    alt="Official Garena Free Fire Character"
                    referrerPolicy="no-referrer"
                    onError={() => {
                      if (profile?.avatarUrl && !avatarImgError) {
                        setAvatarImgError(true);
                      } else {
                        setCharImgError(true);
                      }
                    }}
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
                  REAL-TIME UID DIAGNOSTICS
                </div>
                <div className="mt-1 text-base font-bold text-[#F8FAFC]">
                  Live External API Verification
                </div>
              </div>
            </div>

            {recentChecks.length > 0 && (
              <div className="rounded-2xl krypton-surface p-5 space-y-3">
                <div className="text-xs font-semibold text-[#94A3B8]">
                  Verified Recent Lookups
                </div>
                <div className="divide-y divide-white/10">
                  {recentChecks.slice(0, 4).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setUid(item.uid);
                        setRegion(item.region);
                        void runCheck(item.uid, item.region);
                      }}
                      className="w-full py-2.5 flex items-center justify-between text-left hover:text-[#18B982] transition-colors cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-medium text-[#F8FAFC]">
                          {item.nickname}
                        </div>
                        <div className="text-xs text-[#94A3B8] font-mono-tabular">
                          {item.uid} · {item.region}
                        </div>
                      </div>
                      <span className="text-xs font-mono-tabular text-[#18B982]">
                        Lv.{item.level}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
