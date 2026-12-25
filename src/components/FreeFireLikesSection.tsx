import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Globe,
  Heart,
  Loader2,
  Server,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getAuthHeaders, getStoredAuthToken } from '../lib/api.ts';
import {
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
import type {
  ApiRegionCode,
  AuthUser,
  FreeFireLikesCount,
  FreeFireLikesOrderResult,
  PublicAppConfig,
} from '../types/krypton.ts';
import { AccountCheckProgressBar } from './AccountCheckProgressBar.tsx';

interface FreeFireLikesSectionProps {
  initialUid?: string;
  currentUser: AuthUser | null;
  publicConfig?: PublicAppConfig | null;
  onFeatureDisabled?: (info: { title?: string; message?: string; featureLabel?: string }) => void;
}

const REGION_LABELS: Record<ApiRegionCode, { ar: string; en: string; fr: string }> = {
  AUTO: { ar: 'تلقائي (AUTO)', en: 'Auto Detect', fr: 'Auto (AUTO)' },
  ME: { ar: 'الشرق الأوسط (ME)', en: 'Middle East (ME)', fr: 'Moyen-Orient (ME)' },
  EU: { ar: 'أوروبا (EU)', en: 'Europe (EU)', fr: 'Europe (EU)' },
  IND: { ar: 'الهند (IND)', en: 'India (IND)', fr: 'Inde (IND)' },
  BD: { ar: 'بنغلاديش (BD)', en: 'Bangladesh (BD)', fr: 'Bangladesh (BD)' },
  BR: { ar: 'البرازيل (BR)', en: 'Brazil (BR)', fr: 'Brésil (BR)' },
  SG: { ar: 'سنغافورة (SG)', en: 'Singapore (SG)', fr: 'Singapour (SG)' },
  ID: { ar: 'إندونيسيا (ID)', en: 'Indonesia (ID)', fr: 'Indonésie (ID)' },
  TH: { ar: 'تايلاند (TH)', en: 'Thailand (TH)', fr: 'Thaïlande (TH)' },
};

const LIKES_PACKAGES: {
  count: FreeFireLikesCount;
  arLabel: string;
  enLabel: string;
  frLabel: string;
}[] = [
  { count: 25, arLabel: 'دفعة سريعة', enLabel: 'Quick Boost', frLabel: 'Pack Rapide' },
  { count: 50, arLabel: 'الأكثر طلباً', enLabel: 'Most Popular', frLabel: 'Populaire' },
  { count: 100, arLabel: 'أقصى طاقة', enLabel: 'Max Pack', frLabel: 'Pack Max' },
];

export function FreeFireLikesSection({
  initialUid,
  currentUser,
  publicConfig,
  onFeatureDisabled,
}: FreeFireLikesSectionProps) {
  const { lang } = useI18n();
  const isAdmin = currentUser?.role === 'admin';
  const [uid, setUid] = useState(initialUid || currentUser?.favoriteUid || '');
  const [selectedCount, setSelectedCount] = useState<FreeFireLikesCount>(25);
  const [region, setRegion] = useState<ApiRegionCode>('AUTO');

  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const [progress, setProgress] = useState<CheckProgressState>({
    stage: 'idle',
    percent: 0,
  });

  const [orderResult, setOrderResult] = useState<FreeFireLikesOrderResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryAfterSec, setRetryAfterSec] = useState<number | null>(null);

  const [sessionHistory, setSessionHistory] = useState<
    Array<{
      id: string;
      uid: string;
      count: FreeFireLikesCount;
      region: string;
      ok: boolean;
      summary: string;
      time: string;
    }>
  >([]);

  useEffect(() => {
    if (initialUid && /^\d{6,12}$/.test(initialUid)) {
      setUid(initialUid);
    }
  }, [initialUid]);

  useEffect(() => {
    if (!retryAfterSec || retryAfterSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryAfterSec((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfterSec]);

  const supportedRegions: ApiRegionCode[] =
    publicConfig?.likesSupportedRegions && publicConfig.likesSupportedRegions.length > 0
      ? publicConfig.likesSupportedRegions
      : ['AUTO', 'ME', 'EU', 'IND', 'BD', 'BR', 'SG', 'ID', 'TH'];

  const cleanUid = uid.replace(/\D/g, '').slice(0, 12);
  const isUidValid = /^\d{6,12}$/.test(cleanUid);

  const handlePasteUid = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        const digits = text.replace(/\D/g, '').slice(0, 12);
        if (digits) setUid(digits);
      }
    } catch {
      // Clipboard access not granted; keep input editable manually
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;

    {
      const uiFlag = publicConfig?.featureFlags?.freefire_ui;
      const likesFlag = publicConfig?.featureFlags?.freefire_likes;
      const blocked =
        uiFlag?.enabled === false ? uiFlag : likesFlag?.enabled === false ? likesFlag : null;
      if (blocked || publicConfig?.freeFireEnabled === false) {
        onFeatureDisabled?.({
          title: blocked?.alertTitle || 'غير متوفر حالياً',
          message:
            blocked?.alertMessage || 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
          featureLabel: blocked?.label || 'خدمة زيادة الإعجابات',
        });
        return;
      }
    }

    if (!isUidValid) {
      setErrorMsg(
        lang === 'ar'
          ? 'يرجى إدخال معرّف لاعب Free Fire صحيح مكوّن من 6 إلى 12 رقماً.'
          : lang === 'fr'
          ? 'Veuillez saisir un UID Free Fire valide composé de 6 à 12 chiffres.'
          : 'Please enter a valid Free Fire Player UID (6 to 12 digits).'
      );
      setOrderResult(null);
      return;
    }

    if (retryAfterSec && retryAfterSec > 0) {
      setErrorMsg(
        lang === 'ar'
          ? `يرجى الانتظار ${retryAfterSec} ثانية قبل إعادة المحاولة.`
          : `Please wait ${retryAfterSec}s before retrying.`
      );
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    setErrorMsg(null);
    setOrderResult(null);
    setProgress({ stage: 'connecting', percent: 14 });

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

    try {
      const token = getStoredAuthToken();
      const outcome = await streamFreeFireLikesOrder({
        body: {
          uid: cleanUid,
          count: selectedCount,
          region,
          idempotencyKey,
          lang,
        },
        headers: getAuthHeaders(token),
        onProgress: (nextState) => setProgress(nextState),
      });

      const nowTime = new Date().toLocaleTimeString(lang === 'ar' ? 'ar-DZ' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (!outcome.ok || !outcome.result) {
        if (outcome.featureDisabled) {
          onFeatureDisabled?.({
            title: outcome.alertTitle || 'غير متوفر حالياً',
            message:
              outcome.alertMessage ||
              outcome.error ||
              'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.',
            featureLabel: 'خدمة زيادة الإعجابات',
          });
          setErrorMsg(null);
          return;
        }
        let fallbackErr: string;
        if (outcome.status === 0) {
          const reachable = await probeServerReachability({ force: true });
          fallbackErr = reachable
            ? getServiceUnavailableMessage('likes', lang)
            : getNetworkOfflineMessage('likes', lang);
        } else {
          markServerOnline();
          fallbackErr =
            lang === 'ar'
              ? 'تعذّر تنفيذ طلب زيادة الإعجابات حالياً.'
              : lang === 'fr'
              ? 'Impossible de traiter la demande de Likes Free Fire pour le moment.'
              : 'Unable to complete the Free Fire Likes order.';
        }

        const finalErr = outcome.error || fallbackErr;
        setErrorMsg(finalErr);
        if (outcome.retryAfterSec) {
          setRetryAfterSec(outcome.retryAfterSec);
        }
        setSessionHistory((prev) => [
          {
            id: idempotencyKey,
            uid: cleanUid,
            count: selectedCount,
            region,
            ok: false,
            summary: finalErr,
            time: nowTime,
          },
          ...prev.slice(0, 7),
        ]);
        return;
      }

      setOrderResult(outcome.result);
      setSessionHistory((prev) => [
        {
          id: outcome.result!.id,
          uid: outcome.result!.uid,
          count: outcome.result!.countRequested,
          region: outcome.result!.region,
          ok: true,
          summary: `+${outcome.result!.likesAdded} Likes`,
          time: nowTime,
        },
        ...prev.slice(0, 7),
      ]);
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <section id="likes-service" className="relative z-10 py-6 sm:py-10">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-8">
        {/* Main Likes Ordering Card */}
        <div className="rounded-2xl krypton-surface-elevated p-4 sm:p-8 lg:p-10 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#D4AF37]">
                <Heart className="h-4 w-4 fill-[#D4AF37]" />
                <span>
                  {lang === 'ar'
                    ? 'خدمة إرسال الإعجابات المباشرة'
                    : lang === 'fr'
                    ? 'SERVICE LIKES FREE FIRE DIRECT'
                    : 'DIRECT FREE FIRE LIKES SERVICE'}
                </span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#F8FAFC]">
                {lang === 'ar'
                  ? 'زيادة إعجابات حساب Free Fire'
                  : lang === 'fr'
                  ? 'Envoyer des Likes Free Fire'
                  : 'Send Free Fire Account Likes'}
              </h2>
            </div>

            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#171717]/90 px-3.5 py-2 text-xs">
              <Server
                className={`h-3.5 w-3.5 shrink-0 ${
                  publicConfig?.likesApiConfigured ? 'text-[#D4AF37]' : 'text-amber-400'
                }`}
              />
              <span className="text-[#94A3B8]">
                {publicConfig?.likesApiConfigured
                  ? (isAdmin && publicConfig.likesProviderName) ||
                    (lang === 'ar' ? 'المزوّد متصل' : 'Provider Connected')
                  : lang === 'ar'
                  ? (isAdmin ? 'بانتظار ربط مزوّد API من الإدارة' : 'الخدمة غير متوفرة حالياً')
                  : lang === 'fr'
                  ? (isAdmin ? 'Fournisseur API en attente de config' : 'Service indisponible')
                  : (isAdmin ? 'Awaiting Admin API Provider Setup' : 'Service Unavailable')}
              </span>
            </div>
          </div>

          {/* Honest Notice when Admin hasn't configured a real Likes API yet */}
          {publicConfig && !publicConfig.likesApiConfigured && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <p className="font-semibold">
                  {isAdmin
                    ? lang === 'ar'
                      ? 'لم يتم تفعيل مزوّد إرسال الإعجابات الخارجي بعد.'
                      : lang === 'fr'
                      ? 'Aucun fournisseur API Likes actif n’est encore configuré.'
                      : 'No active external Likes API provider is configured yet.'
                    : lang === 'ar'
                    ? 'خدمة إرسال الإعجابات غير متاحة حالياً.'
                    : lang === 'fr'
                    ? 'Le service de Likes est actuellement indisponible.'
                    : 'Likes delivery service is currently unavailable.'}
                </p>
                <p className="mt-0.5 text-amber-200/80">
                  {isAdmin
                    ? lang === 'ar'
                      ? 'تلتزم KRYPTON FF بعدم عرض أي نجاح وهمي؛ عند الإرسال سيتم التحقق مباشرة من الخادم وإرجاع حالة الربط الفعلية.'
                      : 'KRYPTON FF never shows fake results; submitting will return the live server status until an Admin connects a real Likes API endpoint.'
                    : lang === 'ar'
                    ? 'تلتزم KRYPTON FF بعدم عرض أي نتائج وهمية؛ يرجى المحاولة لاحقاً.'
                    : 'KRYPTON FF never shows fake results; please try again later.'}
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Row 1: UID + Region */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-8 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="likes-uid-input"
                    className="text-xs sm:text-sm font-semibold text-[#F8FAFC]"
                  >
                    {lang === 'ar'
                      ? 'معرّف اللاعب في Free Fire (UID)'
                      : lang === 'fr'
                      ? 'Identifiant joueur Free Fire (UID)'
                      : 'Free Fire Player UID'}
                  </label>
                  {currentUser?.favoriteUid && (
                    <button
                      type="button"
                      onClick={() => setUid(currentUser.favoriteUid || '')}
                      className="text-[11px] font-medium text-[#D4AF37] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>
                        {lang === 'ar'
                          ? `استخدام المفضّل (${currentUser.favoriteUid})`
                          : `Use Saved (${currentUser.favoriteUid})`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="relative flex items-center">
                  <input
                    id="likes-uid-input"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={12}
                    value={cleanUid}
                    onChange={(e) => setUid(e.target.value.replace(/\D/g, '').slice(0, 12))}
                    disabled={loading}
                    placeholder="1234567890"
                    className="w-full min-h-[52px] rounded-xl border border-white/10 bg-[#171717] px-3.5 sm:px-4 pe-20 sm:pe-24 text-base sm:text-lg font-mono-tabular font-bold tracking-wider text-white placeholder:text-white/25 focus:border-[#D4AF37] focus:outline-none disabled:opacity-60 transition-colors"
                  />
                  <div className="absolute end-2 flex items-center gap-1">
                    {cleanUid && !loading && (
                      <button
                        type="button"
                        onClick={() => setUid('')}
                        aria-label="Clear UID"
                        className="rounded-lg p-1.5 text-[#94A3B8] hover:text-white hover:bg-white/10 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handlePasteUid()}
                      disabled={loading}
                      className="rounded-lg border border-white/10 bg-[#1F1F1F] px-2.5 py-1.5 text-[11px] font-medium text-[#F5F1E6] hover:border-[#D4AF37]/50 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <ClipboardPaste className="h-3.5 w-3.5 text-[#D4AF37]" />
                      <span className="hidden sm:inline">
                        {lang === 'ar' ? 'لصق' : lang === 'fr' ? 'Coller' : 'Paste'}
                      </span>
                    </button>
                  </div>
                </div>

                <p className="text-[11px] text-[#94A3B8]">
                  {lang === 'ar'
                    ? 'أدخل أرقام معرّف الحساب فقط (من 6 إلى 12 رقماً) كما يظهر في ملفك باللعبة.'
                    : lang === 'fr'
                    ? 'Saisissez uniquement les 6 à 12 chiffres de votre UID Free Fire public.'
                    : 'Enter 6 to 12 numeric digits matching your public Free Fire Player ID.'}
                </p>
              </div>

              <div className="md:col-span-4 space-y-2">
                <label
                  htmlFor="likes-region-select"
                  className="block text-xs sm:text-sm font-semibold text-[#F8FAFC]"
                >
                  {lang === 'ar'
                    ? 'السيرفر / المنطقة'
                    : lang === 'fr'
                    ? 'Région du serveur'
                    : 'Server Region'}
                </label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#D4AF37]" />
                  <select
                    id="likes-region-select"
                    value={region}
                    onChange={(e) => setRegion(e.target.value as ApiRegionCode)}
                    disabled={loading}
                    className="w-full min-h-[52px] rounded-xl border border-white/10 bg-[#171717] ps-10 pe-4 text-sm font-medium text-white focus:border-[#D4AF37] focus:outline-none disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {supportedRegions.map((reg) => (
                      <option key={reg} value={reg}>
                        {REGION_LABELS[reg]?.[lang] || reg}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Row 2: Likes Amount Selector (25 / 50 / 100) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-[#F8FAFC]">
                  {lang === 'ar'
                    ? 'اختر عدد الإعجابات المطلوب'
                    : lang === 'fr'
                    ? 'Choisissez le nombre de Likes'
                    : 'Select Likes Package'}
                </span>
                <span className="text-[11px] font-mono-tabular text-[#D4AF37]">
                  25 / 50 / 100
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-4" role="radiogroup" aria-label="Likes Count">
                {LIKES_PACKAGES.map((pkg) => {
                  const isSelected = selectedCount === pkg.count;
                  const subLabel =
                    lang === 'ar'
                      ? pkg.arLabel
                      : lang === 'fr'
                      ? pkg.frLabel
                      : pkg.enLabel;
                  return (
                    <button
                      key={pkg.count}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={loading}
                      onClick={() => setSelectedCount(pkg.count)}
                      className={`group relative min-w-0 rounded-xl border p-2.5 sm:p-5 text-center transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-60 ${
                        isSelected
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 ring-2 ring-[#D4AF37]/35 shadow-lg shadow-[#D4AF37]/10'
                          : 'border-white/12 bg-[#171717] hover:border-[#D4AF37]/50 hover:bg-[#1F1F1F]'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1 sm:gap-1.5">
                        <Heart
                          className={`h-3.5 w-3.5 sm:h-5 sm:w-5 shrink-0 transition-transform duration-150 ${
                            isSelected
                              ? 'text-[#D4AF37] fill-[#D4AF37] scale-110'
                              : 'text-[#94A3B8] group-hover:text-[#D4AF37]'
                          }`}
                        />
                        <span
                          className={`font-mono-tabular text-lg sm:text-3xl font-black ${
                            isSelected ? 'text-[#D4AF37]' : 'text-[#F8FAFC]'
                          }`}
                        >
                          +{pkg.count}
                        </span>
                      </div>
                      <div className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs font-semibold text-[#F5F1E6]/90 truncate">
                        {lang === 'ar' ? 'إعجاب' : 'Likes'}
                      </div>
                      <div className="mt-0.5 text-[10px] text-[#94A3B8] truncate">{subLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submit Button */}
            <div className="pt-1">
              <button
                type="submit"
                disabled={loading || (retryAfterSec !== null && retryAfterSec > 0)}
                className="w-full min-h-[54px] rounded-xl bg-[#D4AF37] px-6 py-3.5 text-sm sm:text-base font-extrabold text-[#171717] hover:bg-[#E5C158] active:scale-[0.99] transition-all duration-150 flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed shadow-lg shadow-[#D4AF37]/20"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>
                      {lang === 'ar'
                        ? `جاري إرسال +${selectedCount} إعجاب...`
                        : lang === 'fr'
                        ? `Envoi de +${selectedCount} Likes en cours...`
                        : `Sending +${selectedCount} Likes...`}
                    </span>
                  </>
                ) : retryAfterSec && retryAfterSec > 0 ? (
                  <>
                    <Clock className="h-5 w-5" />
                    <span>
                      {lang === 'ar'
                        ? `انتظر ${retryAfterSec} ثانية قبل الطلب التالي`
                        : `Wait ${retryAfterSec}s before next request`}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5" />
                    <span>
                      {lang === 'ar'
                        ? `إرسال ${selectedCount} إعجاباً إلى الحساب`
                        : lang === 'fr'
                        ? `Envoyer ${selectedCount} Likes maintenant`
                        : `Send ${selectedCount} Likes Now`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Live Progress Bar */}
          {progress.stage !== 'idle' && progress.stage !== 'error' && (
            <AccountCheckProgressBar
              game="likes"
              stage={progress.stage}
              percent={progress.percent}
              lang={lang}
              providerLabel={isAdmin ? (publicConfig?.likesProviderName || null) : null}
            />
          )}

          {/* Explicit Error Banner (Never Faked) */}
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/45 bg-red-500/10 p-4 sm:p-5 flex items-start gap-3"
            >
              <ShieldAlert className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-bold text-red-300">
                  {lang === 'ar'
                    ? 'تعذّر إتمام الطلب'
                    : lang === 'fr'
                    ? 'Échec de la commande'
                    : 'Order Could Not Be Completed'}
                </div>
                <p className="text-xs sm:text-sm text-red-200/90 leading-relaxed break-words">
                  {errorMsg}
                </p>
              </div>
            </div>
          )}

          {/* Real API Execution Result Card */}
          {orderResult && (
            <div
              data-testid="likes-order-result"
              className="rounded-2xl border border-[#D4AF37]/55 bg-[#171717] p-5 sm:p-6 space-y-5 shadow-xl shadow-[#D4AF37]/10"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40">
                    <CheckCircle2 className="h-5 w-5 text-[#D4AF37]" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-[#D4AF37]">
                      {lang === 'ar'
                        ? 'تم تنفيذ الطلب بنجاح'
                        : lang === 'fr'
                        ? 'Commande exécutée avec succès'
                        : 'Likes Delivered Successfully'}
                    </div>
                    <div className="text-xs text-[#94A3B8]">
                      {isAdmin && orderResult.providerName ? `${orderResult.providerName} · ` : ''}
                      <span className="font-mono-tabular">{orderResult.latencyMs}ms</span>
                    </div>
                  </div>
                </div>

                <span className="rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-3 py-1.5 font-mono-tabular text-sm font-extrabold text-[#D4AF37]">
                  +{orderResult.likesAdded} {lang === 'ar' ? 'إعجاب' : 'Likes'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-3.5">
                  <div className="text-[11px] text-[#94A3B8]">
                    {lang === 'ar' ? 'معرّف الحساب UID' : 'Player UID'}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-white" dir="ltr">
                    {orderResult.uid}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-3.5">
                  <div className="text-[11px] text-[#94A3B8]">
                    {lang === 'ar' ? 'اسم اللاعب' : 'Nickname'}
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#F5F1E6] truncate">
                    {orderResult.nickname || '—'}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-3.5">
                  <div className="text-[11px] text-[#94A3B8]">
                    {lang === 'ar' ? 'الإعجابات قبل ← بعد' : 'Likes Before → After'}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-[#D4AF37]" dir="ltr">
                    {typeof orderResult.likesBefore === 'number' && typeof orderResult.likesAfter === 'number'
                      ? `${orderResult.likesBefore.toLocaleString()} → ${orderResult.likesAfter.toLocaleString()}`
                      : `+${orderResult.likesAdded}`}
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#1F1F1F] p-3.5">
                  <div className="text-[11px] text-[#94A3B8]">
                    {lang === 'ar' ? 'السيرفر' : 'Region'}
                  </div>
                  <div className="mt-1 font-mono-tabular text-sm font-bold text-white">
                    {orderResult.region}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#1F1F1F]/80 px-4 py-3 text-xs text-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <span>{orderResult.message}</span>
                <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                  {new Date(orderResult.processedAt).toLocaleString(
                    lang === 'ar' ? 'ar-DZ' : 'en-US'
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Session History Log */}
          {sessionHistory.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="text-xs font-semibold text-[#94A3B8]">
                {lang === 'ar' ? 'سجل طلبات الجلسة الحالية' : 'Recent Session Requests'}
              </div>
              <div className="space-y-2">
                {sessionHistory.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-white/10 bg-[#171717]/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs min-w-0"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          item.ok ? 'bg-[#D4AF37]' : 'bg-red-400'
                        }`}
                      />
                      <span className="font-mono-tabular font-bold text-white" dir="ltr">
                        {item.uid}
                      </span>
                      <span className="text-[#94A3B8]">({item.region})</span>
                      <span className="font-mono-tabular text-[#D4AF37] font-semibold">
                        +{item.count}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] min-w-0 max-w-full">
                      <span className={`break-words ${item.ok ? 'text-[#F5F1E6]' : 'text-red-300'}`}>
                        {item.summary}
                      </span>
                      <span className="font-mono-tabular text-[#94A3B8] shrink-0">{item.time}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 3-Step Guide (#how-it-works) */}
        <div id="how-it-works" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl krypton-surface p-5 space-y-2">
            <div className="font-mono-tabular text-xs font-bold text-[#D4AF37]">01</div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
              {lang === 'ar'
                ? 'أدخل معرّف اللاعب (UID)'
                : lang === 'fr'
                ? 'Saisissez votre UID'
                : 'Enter Player UID'}
            </h3>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              {lang === 'ar'
                ? 'انسخ معرّف حسابك في Free Fire (من 6 إلى 12 رقماً) وألصقه مباشرة دون الحاجة لأي كلمة مرور.'
                : 'Paste your public 6–12 digit Free Fire UID without sharing any login credentials.'}
            </p>
          </div>

          <div className="rounded-2xl krypton-surface p-5 space-y-2">
            <div className="font-mono-tabular text-xs font-bold text-[#D4AF37]">02</div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
              {lang === 'ar'
                ? 'اختر باقة الإعجابات'
                : lang === 'fr'
                ? 'Choisissez votre pack'
                : 'Choose Likes Count'}
            </h3>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              {lang === 'ar'
                ? 'حدّد الباقة المناسبة لحسابك: 25 أو 50 أو 100 إعجاباً مع اختيار السيرفر المناسب.'
                : 'Pick 25, 50, or 100 Likes and confirm your server region.'}
            </p>
          </div>

          <div className="rounded-2xl krypton-surface p-5 space-y-2">
            <div className="font-mono-tabular text-xs font-bold text-[#D4AF37]">03</div>
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F8FAFC]">
              {lang === 'ar'
                ? 'تابع التقدم والنتيجة الحقيقية'
                : lang === 'fr'
                ? 'Suivez le résultat réel'
                : 'Track Live Execution'}
            </h3>
            <p className="text-xs leading-relaxed text-[#94A3B8]">
              {lang === 'ar'
                ? 'راقب شريط التقدم المباشر واستلم تقرير التنفيذ الفعلي الوارد من مزوّد الخدمة المعتمد.'
                : 'Watch the live progress stages and verify the real delivery summary returned by the API.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
