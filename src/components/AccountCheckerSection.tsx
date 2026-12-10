import {
  AlertTriangle,
  CheckCircle2,
  Gem,
  Heart,
  Loader2,
  Search,
  Shield,
  Sparkles,
  UserCheck,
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

  const runCheck = async (targetUid: string, targetRegion: ServerRegion) => {
    const cleanUid = targetUid.trim();
    if (!/^\d{6,12}$/.test(cleanUid)) {
      setError(
        'أدخل معرف Free Fire UID صحيح (6–12 رقماً) · Enter a valid 6–12 digit Free Fire UID · Entrez un UID Free Fire valide (6 à 12 chiffres).'
      );
      return;
    }
    const captchaRequired = publicConfig?.humanVerificationEnabled !== false;
    const hasCaptcha = Boolean(captcha.turnstileToken || captcha.challengeProof);
    if (captchaRequired && !hasCaptcha) {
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
        } else if (res.status === 401) {
          setError(
            'مفتاح API غير صحيح أو غير صالح (401 Unauthorized) · Invalid or expired Free Fire API key.'
          );
        } else if (res.status === 403) {
          setError(
            'تم رفض الوصول أو تعذّر التحقق البشري (403 Forbidden) · Access denied by server or API.'
          );
        } else if (res.status === 404) {
          setError(
            'لم يتم العثور على الحساب لهذا الـ UID (404 Not Found) · Free Fire account not found.'
          );
        } else if (res.status === 429) {
          setError(
            'تم تجاوز حد الطلبات المسموح به، يرجى الانتظار قليلاً (429 Rate Limited).'
          );
        } else if (res.status === 500) {
          setError(
            'خطأ داخلي في خادم مزوّد Free Fire API (500 Internal Server Error) · Upstream server error.'
          );
        } else if (res.status === 503) {
          setError(
            'خدمة فحص Free Fire API غير متوفرة حالياً (503) · Free Fire API provider unavailable.'
          );
        } else if (res.status >= 500) {
          setError(
            `خطأ من الخادم أو مزوّد Free Fire API (${res.status}) · Upstream server error.`
          );
        } else {
          setError(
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
            level: fetchedProfile.level ?? 0,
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
                    لا يعرض النظام أي نتائج وهمية. اضبط <code className="font-mono-tabular">FREE_FIRE_API_KEY</code> على الخادم لتفعيل الفحص المباشر (No mock data is ever fabricated / Aucune donnée fictive).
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

            {/* Real API Profile Output (Strictly 5 Core Elements) */}
            {profile ? (
              <div
                data-testid="account-checker-result"
                className="rounded-xl border border-white/10 bg-[#06090D]/90 overflow-hidden"
              >
                {/* 1. Banner */}
                <div className="relative h-36 sm:h-44 w-full overflow-hidden border-b border-white/10 bg-[#0B1117]">
                  <img
                    src={resolvedBannerSrc}
                    alt={`${profile.nickname} banner`}
                    referrerPolicy="no-referrer"
                    onError={() => setBannerImgError(true)}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#06090D] via-[#06090D]/40 to-transparent" />
                  <div className="absolute bottom-3 inset-x-4 sm:inset-x-6 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[#94A3B8]">
                        الاسم / Player Name
                      </div>
                      {/* 2. Name */}
                      <h3 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] leading-tight">
                        {profile.nickname}
                      </h3>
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
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#18B982]/50 bg-[#18B982]/15 px-3.5 py-2 text-xs font-semibold text-[#18B982] hover:bg-[#18B982] hover:text-[#06090D] transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
                    >
                      <Gem className="h-3.5 w-3.5" />
                      <span>Top-Up This Account</span>
                    </button>
                  </div>
                </div>

                {/* 3, 4, 5. Level, Likes & Account Status */}
                <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* 3. Level */}
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#18B982]" />
                      <span>المستوى / Level</span>
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                      {typeof profile.level === 'number' && profile.level > 0
                        ? `Lv. ${profile.level}`
                        : 'غير متاح'}
                    </div>
                  </div>

                  {/* 4. Likes */}
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <Heart className="h-3.5 w-3.5 text-[#9333EA]" />
                      <span>الإعجابات / Likes</span>
                    </div>
                    <div className="font-mono-tabular text-xl font-bold text-[#F8FAFC]">
                      {typeof profile.likes === 'number' && profile.likes >= 0
                        ? profile.likes.toLocaleString()
                        : 'غير متاح'}
                    </div>
                  </div>

                  {/* 5. Account Status */}
                  <div className="rounded-xl border border-white/10 bg-[#0B1117] p-4 space-y-1">
                    <div className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
                      <UserCheck className="h-3.5 w-3.5 text-[#22D3EE]" />
                      <span>حالة الحساب / Account Status</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1.5 text-sm sm:text-base font-bold ${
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
                  </div>
                </div>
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
                        {item.level > 0 ? `Lv.${item.level}` : 'غير متاح'}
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
