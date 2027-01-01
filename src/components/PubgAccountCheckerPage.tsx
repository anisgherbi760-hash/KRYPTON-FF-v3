import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Crosshair,
  Dna,
  Globe,
  Loader2,
  Search,
  Shield,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getAuthHeaders, getStoredAuthToken } from '../lib/api.ts';
import { formatAlgiersTime } from '../lib/dateTime.ts';
import { streamAccountCheck, type CheckProgressState } from '../lib/checkStream.ts';
import {
  getNetworkOfflineMessage,
  getServiceUnavailableMessage,
  markServerOnline,
  probeServerReachability,
} from '../lib/connectivity.ts';
import { useI18n } from '../lib/i18n.ts';
import {
  PUBG_SUPPORTED_REGIONS,
  type AuthUser,
  type PubgAccountProfile,
  type PubgCheckLog,
  type PubgRegionCode,
  type PublicAppConfig,
} from '../types/krypton.ts';
import { AccountCheckProgressBar } from './AccountCheckProgressBar.tsx';

interface PubgAccountCheckerPageProps {
  publicConfig?: PublicAppConfig | null;
  currentUser?: AuthUser | null;
  dnaEnabled?: boolean;
  onOpenDnaCard?: (profile: PubgAccountProfile) => void;
  onRequireAuth?: (mode: 'login' | 'register', notice?: string) => void;
  onFeatureDisabled?: (info: { title?: string; message?: string; featureLabel?: string }) => void;
  onBackToHome: () => void;
}

const PUBG_REGION_LABELS: Record<PubgRegionCode, string> = {
  AUTO: 'AUTO — Auto Detect',
  GLOBAL: 'GLOBAL — Global Server',
  ME: 'ME — Middle East',
  EU: 'EU — Europe',
  NA: 'NA — North America',
  ASIA: 'ASIA — Asia',
  KRJP: 'KRJP — Korea / Japan',
  TW: 'TW — Taiwan',
  VN: 'VN — Vietnam',
  SA: 'SA — South America',
};

export function PubgAccountCheckerPage({
  publicConfig,
  currentUser,
  dnaEnabled = true,
  onOpenDnaCard,
  onRequireAuth,
  onFeatureDisabled,
  onBackToHome,
}: PubgAccountCheckerPageProps) {
  const { lang } = useI18n();
  const isRtl = lang === 'ar';
  const BackArrow = isRtl ? ArrowRight : ArrowLeft;

  const supportedRegions: PubgRegionCode[] =
    publicConfig?.pubgSupportedRegions && publicConfig.pubgSupportedRegions.length > 0
      ? (publicConfig.pubgSupportedRegions as PubgRegionCode[])
      : PUBG_SUPPORTED_REGIONS.map((r) => r.code);

  const apiConfigured = Boolean(publicConfig?.pubgApiConfigured);
  const sectionDisabled = publicConfig?.pubgEnabled === false;
  const isAdmin = currentUser?.role === 'admin';
  const activeProviderLabel = isAdmin ? (publicConfig?.pubgActiveProviderName || null) : null;

  const [playerId, setPlayerId] = useState('');
  const [region, setRegion] = useState<PubgRegionCode>(supportedRegions[0] || 'AUTO');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PubgAccountProfile | null>(null);
  const [recentLookups, setRecentLookups] = useState<PubgCheckLog[]>([]);
  const [progress, setProgress] = useState<CheckProgressState>({ stage: 'idle', percent: 0 });
  const [avatarError, setAvatarError] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);
  const [pubgIconError, setPubgIconError] = useState(false);
  const lookupAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      lookupAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!supportedRegions.includes(region) && supportedRegions[0]) {
      setRegion(supportedRegions[0]);
    }
  }, [supportedRegions, region]);

  const runPubgCheck = async (targetUid: string, targetRegion: PubgRegionCode) => {
    {
      const uiFlag = publicConfig?.featureFlags?.pubg_ui;
      const checkerFlag = publicConfig?.featureFlags?.pubg_checker;
      const blocked = uiFlag?.enabled === false ? uiFlag : checkerFlag?.enabled === false ? checkerFlag : null;
      if (blocked || sectionDisabled) {
        onFeatureDisabled?.({
          title: blocked?.alertTitle || 'غير متوفر حالياً',
          message: blocked?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
          featureLabel: blocked?.label || 'فحص حسابات PUBG',
        });
        return;
      }
    }

    if (!currentUser) {
      const authMsg =
        lang === 'ar'
          ? 'يجب تسجيل الدخول أولاً لاستخدام خدمة فحص حسابات PUBG.'
          : lang === 'fr'
          ? 'Veuillez vous connecter pour utiliser le vérificateur de comptes PUBG.'
          : 'Please sign in first to use the PUBG account checker.';
      setProgress({ stage: 'idle', percent: 0 });
      setError(authMsg);
      onRequireAuth?.('login', authMsg);
      return;
    }

    const cleanUid = targetUid.trim();
    if (!/^\d{5,15}$/.test(cleanUid)) {
      setProgress({ stage: 'idle', percent: 0 });
      setError(
        lang === 'ar'
          ? 'أدخل معرف PUBG Mobile Player ID صحيح (5 إلى 15 رقماً).'
          : lang === 'fr'
          ? 'Veuillez saisir un Player ID PUBG Mobile valide (5 à 15 chiffres).'
          : 'Enter a valid PUBG Mobile Player ID (5 to 15 digits).'
      );
      return;
    }

    lookupAbortRef.current?.abort();
    const controller = new AbortController();
    lookupAbortRef.current = controller;

    setLoading(true);
    setError(null);
    setProfile(null);
    setAvatarError(false);
    setProgress({ stage: 'connecting', percent: 12 });

    try {
      const result = await streamAccountCheck<PubgAccountProfile>({
        endpoint: '/api/pubg/check-account',
        headers: getAuthHeaders(getStoredAuthToken()),
        body: {
          uid: cleanUid,
          region: targetRegion,
          lang,
        },
        signal: controller.signal,
        onProgress: setProgress,
        onPartial: (partialProfile) => {
          setProfile((prev) =>
            prev && prev.uid === partialProfile.uid
              ? {
                  ...prev,
                  ...partialProfile,
                  clan: partialProfile.clan
                    ? { ...(prev.clan || {}), ...partialProfile.clan }
                    : prev.clan,
                  statistics: partialProfile.statistics
                    ? { ...(prev.statistics || {}), ...partialProfile.statistics }
                    : prev.statistics,
                }
              : partialProfile
          );
        },
      });

      if (result.aborted) return;

      if (!result.ok || !result.profile) {
        if (result.status === 401) {
          const authMsg =
            lang === 'ar'
              ? 'يجب تسجيل الدخول أولاً لاستخدام خدمة فحص حسابات PUBG.'
              : lang === 'fr'
              ? 'Veuillez vous connecter pour utiliser le vérificateur de comptes PUBG.'
              : 'Please sign in first to use the PUBG account checker.';
          setError(authMsg);
          onRequireAuth?.('login', authMsg);
          return;
        }
        if (result.featureDisabled) {
          onFeatureDisabled?.({
            title: result.alertTitle || 'غير متوفر حالياً',
            message: result.alertMessage || result.error || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
            featureLabel: 'فحص حسابات PUBG',
          });
          setError(null);
          return;
        }
        if (result.error) {
          setError(result.error);
        } else if (result.status === 503) {
          setError(
            lang === 'ar'
              ? 'مزود PUBG API غير مُعدّ أو غير مفعّل حالياً في لوحة الإدارة.'
              : lang === 'fr'
              ? 'Aucun fournisseur API PUBG Mobile actif n’est configuré.'
              : 'No active PUBG Mobile API provider is currently configured.'
          );
        } else if (result.status === 404) {
          setError(
            lang === 'ar'
              ? 'لم يتم العثور على حساب PUBG Mobile بهذا المعرّف.'
              : lang === 'fr'
              ? 'Aucun compte PUBG Mobile trouvé avec ce Player ID.'
              : 'PUBG Mobile player not found for this Player ID.'
          );
        } else if (result.status === 0) {
          const reachable = await probeServerReachability({ force: true });
          setError(
            reachable
              ? getServiceUnavailableMessage('pubg', lang)
              : getNetworkOfflineMessage('pubg', lang)
          );
        } else {
          markServerOnline();
          setError(
            lang === 'ar'
              ? 'تعذّر فحص حساب PUBG Mobile من الخادم.'
              : lang === 'fr'
              ? 'Échec de la récupération des informations du compte PUBG Mobile.'
              : 'Failed to retrieve PUBG Mobile account information.'
          );
        }
        return;
      }

      markServerOnline();
      const found = result.profile;
      setProfile(found);
      setRecentLookups((prev) =>
        [
          {
            id: `${found.uid}-${Date.now()}`,
            game: 'pubg' as const,
            uid: found.uid,
            region: found.region || targetRegion,
            nickname: found.nickname || 'Unknown',
            level: found.level ?? 0,
            providerName: found.providerName ?? null,
            success: true,
            checkedAt: found.checkedAt,
          },
          ...prev.filter((item) => item.uid !== found.uid),
        ].slice(0, 4)
      );
    } catch {
      if (controller.signal.aborted) return;
      setProgress({ stage: 'error', percent: 0 });
      const reachable = await probeServerReachability({ force: true });
      setError(
        reachable
          ? getServiceUnavailableMessage('pubg', lang)
          : getNetworkOfflineMessage('pubg', lang)
      );
    } finally {
      if (lookupAbortRef.current === controller) {
        lookupAbortRef.current = null;
        setLoading(false);
      }
    }
  };

  const statEntries = profile?.statistics
    ? [
        {
          label: lang === 'ar' ? 'المباريات' : lang === 'fr' ? 'Matchs' : 'Matches',
          value: profile.statistics.matches,
        },
        {
          label: lang === 'ar' ? 'الانتصارات (Wins)' : lang === 'fr' ? 'Victoires' : 'Wins',
          value: profile.statistics.wins,
        },
        {
          label: lang === 'ar' ? 'أفضل 10 (Top 10)' : 'Top 10',
          value: profile.statistics.top10,
        },
        {
          label: lang === 'ar' ? 'الإقصاءات (Kills)' : lang === 'fr' ? 'Éliminations' : 'Kills',
          value: profile.statistics.kills,
        },
        {
          label: 'K/D Ratio',
          value: profile.statistics.kd ?? profile.statistics.kdRatio,
        },
        {
          label: lang === 'ar' ? 'نسبة الفوز' : lang === 'fr' ? 'Taux de victoire' : 'Win Rate',
          value: profile.statistics.winRate,
        },
        {
          label: lang === 'ar' ? 'نسبة الهيدشوت' : 'Headshot %',
          value: profile.statistics.headshotRate,
        },
        {
          label: lang === 'ar' ? 'متوسط الضرر' : lang === 'fr' ? 'Dégâts moy.' : 'Avg Damage',
          value: profile.statistics.damageAvg ?? profile.statistics.avgDamage,
        },
      ].filter((item) => item.value !== undefined && item.value !== null && String(item.value).trim() !== '')
    : [];

  const clanEntries = profile?.clan
    ? [
        {
          label: lang === 'ar' ? 'اسم الكلان' : lang === 'fr' ? 'Nom du Clan' : 'Clan Name',
          value: profile.clan.name,
        },
        {
          label: lang === 'ar' ? 'وسم الكلان' : 'Clan Tag',
          value: profile.clan.tag,
        },
        {
          label: lang === 'ar' ? 'معرّف الكلان' : 'Clan ID',
          value: profile.clan.id,
        },
        {
          label: lang === 'ar' ? 'مستوى الكلان' : 'Clan Level',
          value: profile.clan.level,
        },
        {
          label: lang === 'ar' ? 'الدور في الكلان' : 'Clan Role',
          value: profile.clan.role,
        },
      ].filter((item) => item.value !== undefined && item.value !== null && String(item.value).trim() !== '')
    : [];

  return (
    <section className="relative z-10 pb-16">
      {/* Dedicated PUBG Hero Backdrop */}
      <div className="relative overflow-hidden border-b border-white/10 bg-[#080B16]">
        {!heroImgError && (
          <img
            src="/assets/pubg/pubg_official_keyart.webp"
            alt="PUBG Mobile official key art backdrop"
            width={400}
            height={400}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="absolute inset-0 h-full w-full object-cover object-center opacity-35"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#080B16]/65 via-[#080B16]/80 to-[#080B16]" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#0E1326]/90 px-4 py-2 min-h-[44px] text-xs sm:text-sm font-semibold text-[#F8FAFC] hover:border-amber-400/60 transition-colors cursor-pointer"
            >
              <BackArrow className="h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {lang === 'ar'
                  ? 'العودة للرئيسية'
                  : lang === 'fr'
                  ? 'Retour à l’accueil'
                  : 'Back to Home'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-mono-tabular text-amber-200 max-w-full">
                <Crosshair className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span className="truncate">
                  {isAdmin && activeProviderLabel
                    ? `API: ${activeProviderLabel}`
                    : lang === 'ar'
                    ? 'فحص مباشر: PUBG MOBILE'
                    : lang === 'fr'
                    ? 'VÉRIFICATION DIRECTE : PUBG MOBILE'
                    : 'LIVE CHECKER: PUBG MOBILE'}
                </span>
              </div>
            </div>
          </div>

          <div className="max-w-3xl space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
              KRYPTON · PUBG MOBILE
            </p>
            <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#F8FAFC] text-balance">
              PUBG MOBILE ACCOUNT CHECKER
            </h1>
            <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed">
              {lang === 'ar'
                ? 'فحص فوري لبيانات حساب PUBG Mobile باستخدام Player ID (UID). تُعرض فقط المعلومات الرسمية المرجعة من مزود API المفعّل دون أي بيانات تخمينية.'
                : lang === 'fr'
                ? 'Vérification instantanée de compte PUBG Mobile par Player ID (UID). Seules les données réelles retournées par le fournisseur actif sont affichées.'
                : 'Live PUBG Mobile player inspection by Player ID (UID). Displays only authentic fields returned by the active PUBG API provider—never fabricated.'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Checker Workspace */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Input Form & Status */}
          <div className="lg:col-span-7 min-w-0 rounded-2xl krypton-surface p-5 sm:p-7 space-y-5">
            {sectionDisabled && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {lang === 'ar'
                      ? 'قسم PUBG Mobile متوقف مؤقتاً من الإدارة'
                      : 'PUBG Mobile Checker Temporarily Disabled'}
                  </div>
                  <p className="text-amber-100/85">
                    {lang === 'ar'
                      ? 'تم تعطيل فحص PUBG Mobile مؤقتاً من إعدادات المنصة.'
                      : 'This section has been paused from Admin Settings.'}
                  </p>
                </div>
              </div>
            )}

            {!apiConfigured && !sectionDisabled && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-amber-100 flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    {lang === 'ar'
                      ? 'لا يوجد مزود PUBG API مفعّل حالياً'
                      : lang === 'fr'
                      ? 'Aucun fournisseur PUBG API actif'
                      : 'No Active PUBG API Provider Configured'}
                  </div>
                  <p className="text-amber-100/85 leading-relaxed">
                    {isAdmin
                      ? (lang === 'ar'
                          ? 'لا يعرض النظام أي بيانات وهمية أو تخمينية. يجب على المشرف إضافة واختبار وتفعيل مزود حقيقي في قسم PUBG API PROVIDERS داخل لوحة الإدارة.'
                          : lang === 'fr'
                          ? 'Aucune donnée fictive n’est affichée. Un administrateur doit configurer, tester et activer un fournisseur dans PUBG API PROVIDERS.'
                          : 'Zero mock results are shown. An administrator must configure, test, and activate a real provider in Admin -> PUBG API PROVIDERS.')
                      : (lang === 'ar'
                          ? 'لا يعرض النظام أي بيانات وهمية أو تخمينية. خدمة فحص PUBG Mobile غير متوفرة حالياً.'
                          : lang === 'fr'
                          ? 'Aucune donnée fictive n’est affichée. Le service PUBG Mobile est actuellement indisponible.'
                          : 'Zero mock results are shown. PUBG Mobile checker is currently unavailable.')}
                  </p>
                </div>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runPubgCheck(playerId, region);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-7">
                  <label
                    htmlFor="pubg-uid-input"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    Player ID (UID)
                  </label>
                  <input
                    id="pubg-uid-input"
                    type="text"
                    inputMode="numeric"
                    value={playerId}
                    onChange={(e) =>
                      setPlayerId(e.target.value.replace(/[^\d]/g, '').slice(0, 15))
                    }
                    placeholder={
                      lang === 'ar'
                        ? 'أدخل معرّف اللاعب (5 إلى 15 رقماً)'
                        : 'Enter PUBG Player ID (5–15 digits)'
                    }
                    className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#080B16] px-4 py-2.5 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/50 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-5">
                  <label
                    htmlFor="pubg-region-select"
                    className="block text-xs font-medium text-[#94A3B8] mb-1.5"
                  >
                    {lang === 'ar' ? 'المنطقة / السيرفر' : 'Server Region'}
                  </label>
                  <select
                    id="pubg-region-select"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as PubgRegionCode)}
                    className="w-full min-h-[48px] rounded-xl border border-white/10 bg-[#080B16] px-3 py-2.5 text-sm text-[#F8FAFC] focus:border-amber-400 focus:outline-none"
                  >
                    {supportedRegions.map((code) => (
                      <option key={code} value={code}>
                        {PUBG_REGION_LABELS[code] || code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-[#080B16] hover:bg-amber-300 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>
                      {lang === 'ar'
                        ? 'جاري فحص حساب PUBG...'
                        : lang === 'fr'
                        ? 'Vérification en cours...'
                        : 'CHECKING ACCOUNT...'}
                    </span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>
                      {lang === 'ar'
                        ? 'فحص الحساب'
                        : lang === 'fr'
                        ? 'VÉRIFIER LE COMPTE'
                        : 'CHECK ACCOUNT'}
                    </span>
                  </>
                )}
              </button>
            </form>

            <AccountCheckProgressBar
              game="pubg"
              stage={progress.stage}
              percent={progress.percent}
              lang={lang}
              providerLabel={activeProviderLabel}
            />

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-400/40 bg-red-500/10 p-4 text-xs sm:text-sm text-red-200 flex items-start gap-2.5"
              >
                <ShieldAlert className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {recentLookups.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  {lang === 'ar'
                    ? 'عمليات الفحص الأخيرة في هذه الجلسة'
                    : 'Recent Session Lookups'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentLookups.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setPlayerId(item.uid);
                        void runPubgCheck(item.uid, region);
                      }}
                      className="max-w-full inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#080B16] px-3 py-1.5 min-h-[38px] text-xs text-[#E2E8F0] hover:border-amber-400/60 transition-colors cursor-pointer"
                    >
                      <span className="font-semibold truncate">{item.nickname}</span>
                      <span className="font-mono-tabular text-[#94A3B8] shrink-0">
                        #{item.uid}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Live Account Result Card */}
          <div className="lg:col-span-5 min-w-0 rounded-2xl krypton-surface p-5 sm:p-7 space-y-5">
            {!profile && !loading && (
              <div className="py-10 text-center space-y-3">
                {!pubgIconError ? (
                  <img
                    src="/assets/pubg/pubg_app_icon.webp"
                    alt="PUBG Mobile official icon"
                    width={64}
                    height={64}
                    loading="lazy"
                    decoding="async"
                    onError={() => setPubgIconError(true)}
                    className="mx-auto h-16 w-16 rounded-2xl border border-amber-400/40 object-cover shadow-lg"
                  />
                ) : (
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
                    <Crosshair className="h-7 w-7" />
                  </div>
                )}
                <h2 className="font-display text-lg font-bold text-[#F8FAFC]">
                  {lang === 'ar'
                    ? 'بانتظار Player ID للفحص'
                    : lang === 'fr'
                    ? 'En attente d’un Player ID'
                    : 'Ready to Inspect Player'}
                </h2>
                <p className="text-xs text-[#94A3B8] max-w-xs mx-auto leading-relaxed">
                  {lang === 'ar'
                    ? 'أدخل معرّف حساب PUBG Mobile واضغط CHECK ACCOUNT لعرض النتائج الحقيقية المتاحة من API.'
                    : 'Enter a PUBG Mobile Player ID and press CHECK ACCOUNT to view live fields returned by the API.'}
                </p>
              </div>
            )}

            {loading && (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                {!pubgIconError ? (
                  <img
                    src="/assets/pubg/pubg_app_icon.webp"
                    alt="PUBG Mobile official icon"
                    width={56}
                    height={56}
                    loading="lazy"
                    decoding="async"
                    onError={() => setPubgIconError(true)}
                    className="h-14 w-14 rounded-2xl border border-amber-400/45 object-cover shadow-lg"
                  />
                ) : (
                  <Loader2 className="h-8 w-8 animate-spin text-amber-300" />
                )}
                <p className="text-sm font-semibold text-[#F8FAFC]">
                  {lang === 'ar'
                    ? 'جاري جلب بيانات الحساب الحقيقية من مزود PUBG...'
                    : lang === 'fr'
                    ? 'Récupération du profil PUBG Mobile en cours...'
                    : 'Fetching live PUBG Mobile profile from active provider...'}
                </p>
                <span className="font-mono-tabular text-xs font-bold text-amber-300">
                  {progress.percent}%
                </span>
              </div>
            )}

            {profile && !loading && (
              <div className="space-y-5">
                {/* Identity Header */}
                <div className="flex items-center gap-4 pb-4 border-b border-white/10">
                  {profile.avatarUrl && !avatarError ? (
                    <img
                      src={profile.avatarUrl}
                      alt={profile.nickname || 'Player'}
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="h-16 w-16 rounded-2xl object-cover border border-amber-400/50 bg-[#080B16] shrink-0"
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-2xl border border-amber-400/40 bg-amber-500/15 text-amber-300 flex items-center justify-center font-display text-xl font-extrabold shrink-0">
                      {(profile.nickname || 'PU').slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-extrabold text-[#F8FAFC] truncate">
                        {profile.nickname || 'Unknown Player'}
                      </h2>
                      <CheckCircle2 className="h-4 w-4 text-[#00E5FF] shrink-0" />
                    </div>
                    <div className="text-xs font-mono-tabular text-[#94A3B8]">
                      Player ID: <span className="text-[#F8FAFC]">{profile.uid}</span>
                    </div>
                    {isAdmin && profile.providerName && (
                      <div className="text-[11px] text-amber-300 font-medium">
                        {profile.providerName}
                      </div>
                    )}
                  </div>
                </div>

                {/* Core Profile Fields (Only shown when returned or marked unavailable cleanly) */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3">
                    <div className="text-[11px] text-[#94A3B8] truncate">
                      {lang === 'ar' ? 'المستوى (Level)' : lang === 'fr' ? 'Niveau' : 'Level'}
                    </div>
                    <div className="mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] break-words">
                      {profile.level !== undefined
                        ? profile.level
                        : lang === 'ar'
                        ? 'غير متاح'
                        : lang === 'fr'
                        ? 'Indisponible'
                        : 'Unavailable'}
                    </div>
                  </div>

                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3">
                    <div className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                      <Globe className="h-3 w-3 text-cyan-400 shrink-0" />
                      <span className="truncate">{lang === 'ar' ? 'المنطقة (Region)' : lang === 'fr' ? 'Région' : 'Region'}</span>
                    </div>
                    <div className="mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] truncate">
                      {profile.region || (lang === 'ar' ? 'غير متاح' : lang === 'fr' ? 'Indisponible' : 'Unavailable')}
                    </div>
                  </div>

                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3">
                    <div className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-amber-300 shrink-0" />
                      <span className="truncate">{lang === 'ar' ? 'الرتبة (Rank)' : lang === 'fr' ? 'Rang' : 'Rank'}</span>
                    </div>
                    <div className="mt-1 text-sm font-bold text-amber-300 truncate">
                      {profile.rank || (lang === 'ar' ? 'غير متاح' : lang === 'fr' ? 'Indisponible' : 'Unavailable')}
                    </div>
                  </div>

                  <div className="min-w-0 rounded-xl border border-white/10 bg-[#080B16] p-3">
                    <div className="text-[11px] text-[#94A3B8] flex items-center gap-1">
                      <Award className="h-3 w-3 text-[#00E5FF] shrink-0" />
                      <span className="truncate">
                        {lang === 'ar' ? 'نقاط التصنيف (Points)' : lang === 'fr' ? 'Points de rang' : 'Ranking Points'}
                      </span>
                    </div>
                    <div className="mt-1 font-mono-tabular text-base font-bold text-[#F8FAFC] break-words">
                      {profile.rankingPoints !== undefined
                        ? profile.rankingPoints.toLocaleString()
                        : lang === 'ar'
                        ? 'غير متاح'
                        : lang === 'fr'
                        ? 'Indisponible'
                        : 'Unavailable'}
                    </div>
                  </div>
                </div>

                {/* Clan Information (rendered strictly when returned by API) */}
                {clanEntries.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar' ? 'معلومات الكلان (Clan)' : 'Clan Information'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      {clanEntries.map((item) => (
                        <div key={item.label} className="min-w-0">
                          <div className="text-[#94A3B8] text-[11px]">{item.label}</div>
                          <div className="font-semibold text-[#F8FAFC] truncate font-mono-tabular">
                            {String(item.value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Statistics (rendered strictly for fields provided by API) */}
                {statEntries.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#080B16] p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00E5FF]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'ar' ? 'الإحصائيات (Statistics)' : 'Statistics'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {statEntries.map((stat) => (
                        <div
                          key={stat.label}
                          className="min-w-0 rounded-lg border border-white/5 bg-[#0D1219] p-2.5"
                        >
                          <div className="text-[10px] text-[#94A3B8] truncate">{stat.label}</div>
                          <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#F8FAFC] break-words">
                            {typeof stat.value === 'number'
                              ? stat.value.toLocaleString()
                              : String(stat.value)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {onOpenDnaCard && dnaEnabled && (
                  <button
                    type="button"
                    onClick={() => onOpenDnaCard(profile)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs sm:text-sm font-bold text-amber-300 hover:bg-amber-400 hover:text-[#080B16] transition-colors cursor-pointer"
                  >
                    <Dna className="h-4 w-4 shrink-0" />
                    <span>
                      {lang === 'ar'
                        ? 'إنشاء بطاقة DNA'
                        : lang === 'fr'
                        ? 'Générer carte DNA'
                        : 'Generate DNA Card'}
                    </span>
                  </button>
                )}

                {/* Integrity Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-[#94A3B8]">
                  <span className="inline-flex items-center gap-1.5">
                    <Shield className="h-3.5 w-3.5 text-[#00E5FF]" />
                    <span>
                      {lang === 'ar'
                        ? 'بيانات حقيقية مباشرة من API'
                        : 'Live API Data Only'}
                    </span>
                  </span>
                  <span className="font-mono-tabular">
                    {formatAlgiersTime(profile.checkedAt, { includeTz: true })}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
