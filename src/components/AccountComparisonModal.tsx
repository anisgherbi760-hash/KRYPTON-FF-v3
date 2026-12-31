import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitCompare,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apiUrl, getAuthHeaders, getStoredAuthToken, readJsonSafe } from '../lib/api.ts';
import type { ApiRegionCode, FreeFireAccountProfile } from '../types/krypton.ts';

interface AccountComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: 'ar' | 'en' | 'fr';
}

interface CompareSlot {
  id: string;
  uid: string;
  region: ApiRegionCode;
  loading: boolean;
  profile: FreeFireAccountProfile | null;
  error: string | null;
  checkedAt: string | null;
  bannerFailed: boolean;
}

const REGION_OPTIONS: ApiRegionCode[] = ['AUTO', 'IND', 'BD', 'ME', 'EU', 'BR', 'SG', 'ID', 'TH'];
const DEFAULT_BANNER_WEBP = '/assets/freefire/ff_hero_bg.webp';
const DEFAULT_BANNER_JPG = '/assets/freefire/ff_hero_bg.jpg';

const SLOT_COLORS = [
  'text-[#00E5FF]',
  'text-purple-400',
  'text-[#FF6B00]',
  'text-emerald-400',
];

const SLOT_BADGE_BORDERS = [
  'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]',
  'border-purple-400/40 bg-purple-400/10 text-purple-300',
  'border-[#FF6B00]/40 bg-[#FF6B00]/10 text-[#FF8C33]',
  'border-emerald-400/40 bg-emerald-400/10 text-emerald-300',
];

function createEmptySlot(index: number): CompareSlot {
  return {
    id: `slot-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    uid: '',
    region: 'AUTO',
    loading: false,
    profile: null,
    error: null,
    checkedAt: null,
    bannerFailed: false,
  };
}

interface ComparisonRowDef {
  key: string;
  label: { ar: string; en: string; fr: string };
  numericCompare: 'higher_is_better' | 'none';
  getNumeric?: (p: FreeFireAccountProfile) => number | null;
  format: (p: FreeFireAccountProfile | null) => string;
}

const COMPARISON_ROWS: ComparisonRowDef[] = [
  {
    key: 'level',
    label: { ar: 'المستوى (Level)', en: 'Level', fr: 'Niveau' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.level === 'number' && Number.isFinite(p.level) ? p.level : null),
    format: (p) => (p?.level != null ? String(p.level) : 'N/A'),
  },
  {
    key: 'likes',
    label: { ar: 'الإعجابات (Likes)', en: 'Likes', fr: 'Likes' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.likes === 'number' && Number.isFinite(p.likes) ? p.likes : null),
    format: (p) => (p?.likes != null ? p.likes.toLocaleString() : 'N/A'),
  },
  {
    key: 'brRank',
    label: { ar: 'BR Rank', en: 'BR Rank', fr: 'Rang BR' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return 'N/A';
      const base = p.brRank || '';
      if (!base && p.brPoints == null) return 'N/A';
      return `${base || 'N/A'}${p.brPoints != null ? ` (${p.brPoints.toLocaleString()} pts)` : ''}`;
    },
  },
  {
    key: 'brMaxRank',
    label: { ar: 'أعلى BR Rank', en: 'BR Max Rank', fr: 'Meilleur Rang BR' },
    numericCompare: 'none',
    format: (p) => p?.brMaxRank || 'N/A',
  },
  {
    key: 'brPoints',
    label: { ar: 'نقاط BR', en: 'BR Points', fr: 'Points BR' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.brPoints === 'number' && Number.isFinite(p.brPoints) ? p.brPoints : null),
    format: (p) => (p?.brPoints != null ? p.brPoints.toLocaleString() : 'N/A'),
  },
  {
    key: 'csRank',
    label: { ar: 'CS Rank', en: 'CS Rank', fr: 'Rang CS' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return 'N/A';
      const base = p.csRank || '';
      if (!base && p.csStars == null) return 'N/A';
      return `${base || 'N/A'}${p.csStars != null ? ` (${p.csStars} ★)` : ''}`;
    },
  },
  {
    key: 'csMaxRank',
    label: { ar: 'أعلى CS Rank', en: 'CS Max Rank', fr: 'Meilleur Rang CS' },
    numericCompare: 'none',
    format: (p) => p?.csMaxRank || 'N/A',
  },
  {
    key: 'csStars',
    label: { ar: 'نجوم CS', en: 'CS Stars', fr: 'Étoiles CS' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.csStars === 'number' && Number.isFinite(p.csStars) ? p.csStars : null),
    format: (p) => (p?.csStars != null ? p.csStars.toLocaleString() : 'N/A'),
  },
  {
    key: 'exp',
    label: { ar: 'الخبرة (Experience)', en: 'Experience (EXP)', fr: 'Expérience (EXP)' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) => (typeof p.exp === 'number' && Number.isFinite(p.exp) ? p.exp : null),
    format: (p) => (p?.exp != null ? p.exp.toLocaleString() : 'N/A'),
  },
  {
    key: 'region',
    label: { ar: 'المنطقة (Region)', en: 'Region', fr: 'Région' },
    numericCompare: 'none',
    format: (p) => {
      if (!p) return 'N/A';
      const code = p.accountRegion || p.region;
      if (!code) return 'N/A';
      return p.regionName ? `${p.regionFlag ? `${p.regionFlag} ` : ''}${p.regionName} (${code})` : String(code);
    },
  },
  {
    key: 'guildName',
    label: { ar: 'اسم النقابة (Guild Name)', en: 'Guild Name', fr: 'Nom de guilde' },
    numericCompare: 'none',
    format: (p) => p?.guildName || 'N/A',
  },
  {
    key: 'guildId',
    label: { ar: 'معرّف النقابة (Guild ID)', en: 'Guild ID', fr: 'ID de guilde' },
    numericCompare: 'none',
    format: (p) => p?.guildId || 'N/A',
  },
  {
    key: 'guildLevel',
    label: { ar: 'مستوى النقابة (Guild Level)', en: 'Guild Level', fr: 'Niveau de guilde' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.guildLevel === 'number' && Number.isFinite(p.guildLevel) ? p.guildLevel : null,
    format: (p) => (p?.guildLevel != null ? String(p.guildLevel) : 'N/A'),
  },
  {
    key: 'guildMembers',
    label: { ar: 'أعضاء النقابة (Guild Members)', en: 'Guild Members', fr: 'Membres de guilde' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.guildMembers === 'number' && Number.isFinite(p.guildMembers) ? p.guildMembers : null,
    format: (p) => {
      if (p?.guildMembers == null) return 'N/A';
      return p.guildCapacity != null ? `${p.guildMembers} / ${p.guildCapacity}` : String(p.guildMembers);
    },
  },
  {
    key: 'booyahPassBadges',
    label: { ar: 'شارات Booyah Pass', en: 'Booyah Pass Badges', fr: 'Badges Booyah Pass' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.booyahPassBadges === 'number' && Number.isFinite(p.booyahPassBadges)
        ? p.booyahPassBadges
        : null,
    format: (p) => (p?.booyahPassBadges != null ? p.booyahPassBadges.toLocaleString() : 'N/A'),
  },
  {
    key: 'primeLevel',
    label: { ar: 'مستوى Prime', en: 'Prime Level', fr: 'Niveau Prime' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.primeLevel === 'number' && Number.isFinite(p.primeLevel) ? p.primeLevel : null,
    format: (p) => (p?.primeLevel != null ? String(p.primeLevel) : 'N/A'),
  },
  {
    key: 'creditScore',
    label: { ar: 'نقاط السمعة (Credit Score)', en: 'Credit Score', fr: 'Score de crédit' },
    numericCompare: 'higher_is_better',
    getNumeric: (p) =>
      typeof p.creditScore === 'number' && Number.isFinite(p.creditScore) ? p.creditScore : null,
    format: (p) => (p?.creditScore != null ? String(p.creditScore) : 'N/A'),
  },
  {
    key: 'diamondCost',
    label: { ar: 'تكلفة الألماس (Diamond Cost)', en: 'Diamond Cost', fr: 'Diamants dépensés' },
    numericCompare: 'none',
    format: (p) => (p?.diamondCost != null ? p.diamondCost.toLocaleString() : 'N/A'),
  },
  {
    key: 'titleName',
    label: { ar: 'اللقب (Title)', en: 'Title', fr: 'Titre' },
    numericCompare: 'none',
    format: (p) => p?.titleName || (p?.titleId ? `#${p.titleId}` : 'N/A'),
  },
  {
    key: 'accountCreatedDate',
    label: { ar: 'تاريخ إنشاء الحساب', en: 'Account Created', fr: 'Compte créé le' },
    numericCompare: 'none',
    format: (p) => p?.accountCreatedDate || p?.accountCreatedAt || 'N/A',
  },
  {
    key: 'lastLoginDate',
    label: { ar: 'آخر تسجيل دخول', en: 'Last Login', fr: 'Dernière connexion' },
    numericCompare: 'none',
    format: (p) => p?.lastLoginDate || p?.lastLogin || 'N/A',
  },
];

function formatUpdatedTimestamp(iso: string | null, lang: 'ar' | 'en' | 'fr'): string {
  if (!iso) return 'N/A';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString(lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function AccountComparisonModal({ isOpen, onClose, lang }: AccountComparisonModalProps) {
  const [slots, setSlots] = useState<CompareSlot[]>(() => [createEmptySlot(1), createEmptySlot(2)]);
  const [hasCompared, setHasCompared] = useState(false);
  const compareAbortRef = useRef<AbortController | null>(null);

  const isAr = lang === 'ar';
  const isFr = lang === 'fr';

  const txt = useMemo(
    () => ({
      title: isAr
        ? 'مقارنة حسابات Free Fire'
        : isFr
        ? 'Comparaison de Comptes Free Fire'
        : 'Free Fire Account Comparison',
      subtitle: isAr
        ? 'مقارنة مباشرة للإحصائيات الحقيقية من مزودي API المعتمدين (دون تقييم شكل الصور أو اختلاق بيانات)'
        : isFr
        ? 'Comparaison directe des statistiques réelles depuis les fournisseurs API actifs'
        : 'Side-by-side comparison of real account statistics from live API providers',
      playerLabel: (i: number) =>
        isAr ? `اللاعب ${i + 1}` : isFr ? `Joueur ${i + 1}` : `Player ${i + 1}`,
      uidPlaceholder: isAr
        ? 'أدخل UID (6 إلى 12 رقماً)'
        : isFr
        ? 'UID (6–12 chiffres)'
        : 'Enter 6–12 digit UID',
      addPlayer: isAr ? 'إضافة لاعب' : isFr ? 'Ajouter un joueur' : 'Add Player',
      startCompare: isAr ? 'بدء المقارنة' : isFr ? 'Lancer la comparaison' : 'Compare Accounts',
      newCompare: isAr ? 'مقارنة جديدة' : isFr ? 'Nouvelle comparaison' : 'New Comparison',
      retry: isAr ? 'إعادة المحاولة' : isFr ? 'Réessayer' : 'Retry',
      statCol: isAr ? 'الإحصائية' : isFr ? 'Statistique' : 'Statistic',
      identityRow: isAr ? 'الحساب (للتعرف فقط)' : isFr ? 'Compte (identification)' : 'Account (ID only)',
      lastUpdated: isAr ? 'آخر تحديث للبيانات' : isFr ? 'Dernière mise à jour' : 'Last updated',
      noteRanks: isAr
        ? 'يتم إبراز القيمة الأعلى فقط في الإحصائيات الرقمية التصاعدية (مثل المستوى والإعجابات والخبرة). لا يتم اعتبار القيمة الرقمية الأعلى أفضل دائماً في الرتب.'
        : isFr
        ? 'La valeur la plus élevée est mise en évidence uniquement pour les métriques numériques ascendantes. Les rangs ne sont pas classés numériquement.'
        : 'Only unambiguous ascending numeric metrics (e.g. Level, Likes, EXP) are highlighted. Rank strings and descending orders are never auto-ranked.',
      invalidUid: isAr
        ? 'أدخل معرف UID صحيح مكون من 6 إلى 12 رقماً.'
        : isFr
        ? 'Entrez un UID valide de 6 à 12 chiffres.'
        : 'Enter a valid 6–12 digit UID.',
      fetchFailed: isAr
        ? 'تعذّر جلب بيانات هذا الحساب من المزودين حالياً.'
        : isFr
        ? 'Impossible de récupérer ce compte depuis les fournisseurs.'
        : 'Failed to retrieve this account from live providers.',
      verifiedSource: isAr
        ? 'بيانات حقيقية من الخادم الآمن — القيم غير المتوفرة تظهر كـ N/A'
        : isFr
        ? 'Données réelles du serveur sécurisé — Les valeurs absentes affichent N/A'
        : 'Live backend data — unavailable fields are honestly marked N/A',
      regionLabel: isAr ? 'السيرفر' : isFr ? 'Région' : 'Region',
    }),
    [isAr, isFr]
  );

  useEffect(() => {
    if (!isOpen) {
      compareAbortRef.current?.abort();
      compareAbortRef.current = null;
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      compareAbortRef.current?.abort();
      compareAbortRef.current = null;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const updateSlot = (id: string, patch: Partial<CompareSlot>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const fetchSingleSlot = async (slot: CompareSlot, signal?: AbortSignal) => {
    const cleanUid = slot.uid.trim().replace(/[^\d]/g, '');
    if (!/^\d{6,12}$/.test(cleanUid)) {
      updateSlot(slot.id, { loading: false, profile: null, error: txt.invalidUid });
      return;
    }

    updateSlot(slot.id, { loading: true, error: null, profile: null, bannerFailed: false });

    try {
      const res = await fetch(apiUrl('/api/freefire/check-account'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(getStoredAuthToken()),
        },
        credentials: 'include',
        body: JSON.stringify({ uid: cleanUid, region: slot.region }),
        signal,
      });
      const parsed = await readJsonSafe<{
        profile?: FreeFireAccountProfile;
        error?: string;
        errorCode?: string;
      }>(res);

      if (res.status === 401) {
        updateSlot(slot.id, {
          loading: false,
          profile: null,
          error:
            lang === 'ar'
              ? 'يجب تسجيل الدخول أولاً لاستخدام خدمة فحص ومقارنة الحسابات.'
              : lang === 'fr'
              ? 'Veuillez vous connecter pour comparer des comptes.'
              : 'Please sign in first to check and compare accounts.',
        });
        return;
      }

      if (!res.ok || !parsed.data?.profile) {
        const msg = parsed.data?.error || txt.fetchFailed;
        updateSlot(slot.id, { loading: false, profile: null, error: msg });
        return;
      }

      const fetchedProfile = parsed.data.profile;
      updateSlot(slot.id, {
        loading: false,
        profile: fetchedProfile,
        error: null,
        checkedAt: fetchedProfile.checkedAt || new Date().toISOString(),
        bannerFailed: false,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || signal?.aborted) {
        updateSlot(slot.id, { loading: false });
        return;
      }
      updateSlot(slot.id, { loading: false, profile: null, error: txt.fetchFailed });
    }
  };

  const anyLoading = slots.some((s) => s.loading);
  const normalizedUids = slots.map((s) => s.uid.trim().replace(/[^\d]/g, ''));
  const hasDuplicateUids =
    normalizedUids.filter((u) => /^\d{6,12}$/.test(u)).length !==
    new Set(normalizedUids.filter((u) => /^\d{6,12}$/.test(u))).size;

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (anyLoading || hasDuplicateUids) return;
    compareAbortRef.current?.abort();
    const controller = new AbortController();
    compareAbortRef.current = controller;
    setHasCompared(true);
    await Promise.allSettled(slots.map((slot) => fetchSingleSlot(slot, controller.signal)));
  };

  const handleAddSlot = () => {
    if (slots.length >= 4) return;
    setSlots((prev) => [...prev, createEmptySlot(prev.length + 1)]);
  };

  const handleRemoveSlot = (id: string) => {
    if (slots.length <= 2) return;
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const handleReset = () => {
    if (anyLoading) return;
    setSlots([createEmptySlot(1), createEmptySlot(2)]);
    setHasCompared(false);
  };

  const canSubmit = !hasDuplicateUids && normalizedUids.every((u) => /^\d{6,12}$/.test(u));
  const fetchedCount = slots.filter((s) => Boolean(s.profile)).length;

  const latestUpdateIso = slots
    .map((s) => s.checkedAt)
    .filter((v): v is string => Boolean(v))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0] || null;

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={txt.title}
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[900] overflow-y-auto bg-black/80 backdrop-blur-md p-3 sm:p-6"
    >
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="min-h-full flex items-center justify-center"
      >
        <div
          data-testid="account-comparison-dialog"
          className="relative w-full max-w-6xl rounded-3xl border border-[#00E5FF]/30 bg-[#080B16] p-4 sm:p-6 shadow-2xl shadow-[#00E5FF]/10 text-[#F8FAFC]"
        >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4 mb-5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF]">
              <GitCompare className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold text-[#F8FAFC] truncate">
                {txt.title}
              </h3>
              <p className="text-xs text-[#94A3B8]">{txt.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-white/10 transition-colors cursor-pointer"
            aria-label={isAr ? 'إغلاق' : isFr ? 'Fermer' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Input Form */}
        {!hasCompared && (
          <form onSubmit={(e) => void handleCompare(e)} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {slots.map((slot, idx) => (
                <div
                  key={slot.id}
                  className="rounded-2xl border border-white/10 bg-[#0E1326] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold uppercase tracking-wider ${SLOT_COLORS[idx % SLOT_COLORS.length]}`}>
                      {txt.playerLabel(idx)}
                    </span>
                    {slots.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSlot(slot.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-8">
                      <label htmlFor={`compare-uid-${slot.id}`} className="sr-only">
                        {txt.playerLabel(idx)} UID
                      </label>
                      <input
                        id={`compare-uid-${slot.id}`}
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={slot.uid}
                        onChange={(e) =>
                          updateSlot(slot.id, {
                            uid: e.target.value.replace(/[^\d]/g, '').slice(0, 12),
                            error: null,
                          })
                        }
                        placeholder={txt.uidPlaceholder}
                        className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-3.5 py-2 text-sm font-mono-tabular text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#00E5FF] focus:outline-none"
                        required
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor={`compare-region-${slot.id}`} className="sr-only">
                        {txt.regionLabel}
                      </label>
                      <select
                        id={`compare-region-${slot.id}`}
                        value={slot.region}
                        onChange={(e) =>
                          updateSlot(slot.id, { region: e.target.value as ApiRegionCode })
                        }
                        className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#080B16] px-2.5 py-2 text-xs font-mono-tabular font-semibold text-[#F8FAFC] focus:border-[#00E5FF] focus:outline-none"
                      >
                        {REGION_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {hasDuplicateUids && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? 'يوجد معرّف UID مكرر. أدخل حسابات مختلفة لإجراء مقارنة صحيحة.'
                    : isFr
                    ? 'UID en double détecté. Veuillez saisir des comptes différents.'
                    : 'Duplicate UID detected. Please enter distinct accounts to compare.'}
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-1">
              <button
                type="button"
                disabled={slots.length >= 4}
                onClick={handleAddSlot}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 font-bold text-slate-200 hover:bg-white/10 disabled:opacity-40 cursor-pointer transition-colors"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>{txt.addPlayer} ({slots.length}/4)</span>
              </button>

              <button
                type="submit"
                disabled={!canSubmit || anyLoading}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50 transition-all cursor-pointer shadow-lg shadow-cyan-400/20"
              >
                {anyLoading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <GitCompare className="h-4 w-4 shrink-0" />}
                <span>{txt.startCompare}</span>
              </button>
            </div>
          </form>
        )}

        {/* Comparison Results */}
        {hasCompared && (
          <div className="space-y-5">
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0E1326] p-3.5">
              <div className="space-y-0.5 text-xs text-[#94A3B8]">
                <div className="flex items-center gap-1.5 text-[#F8FAFC] font-semibold">
                  <Shield className="h-4 w-4 text-[#00E5FF]" />
                  <span>{txt.verifiedSource}</span>
                </div>
                {latestUpdateIso && (
                  <div className="flex items-center gap-1.5 font-mono-tabular text-[11px]">
                    <Clock className="h-3 w-3 text-[#00E5FF]" />
                    <span>
                      {txt.lastUpdated}: {formatUpdatedTimestamp(latestUpdateIso, lang)}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-2 text-xs font-bold text-[#00E5FF] hover:bg-[#00E5FF]/20 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{txt.newCompare}</span>
                </button>
              </div>
            </div>

            {/* Player Banner/Identity Cards (identification only) */}
            <div className={`grid grid-cols-1 gap-3 ${slots.length >= 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'}`}>
              {slots.map((slot, idx) => {
                const bannerSrc =
                  slot.profile?.bannerUrl && !slot.bannerFailed
                    ? apiUrl(slot.profile.bannerUrl)
                    : DEFAULT_BANNER_WEBP;
                return (
                  <div
                    key={slot.id}
                    className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0E1326]"
                  >
                    <div className="relative h-20 w-full overflow-hidden bg-[#080B16]">
                      <img
                        src={bannerSrc}
                        alt={`${slot.profile?.nickname || slot.uid} banner`}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const el = e.currentTarget;
                          if (!slot.bannerFailed && slot.profile?.bannerUrl) {
                            updateSlot(slot.id, { bannerFailed: true });
                            el.src = DEFAULT_BANNER_WEBP;
                          } else if (!el.src.endsWith(DEFAULT_BANNER_JPG)) {
                            el.src = DEFAULT_BANNER_JPG;
                          }
                        }}
                        className="h-full w-full object-cover opacity-80"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0E1326] via-[#0E1326]/40 to-transparent" />
                      <span
                        className={`absolute top-2 start-2 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${SLOT_BADGE_BORDERS[idx % SLOT_BADGE_BORDERS.length]}`}
                      >
                        {txt.playerLabel(idx)}
                      </span>
                    </div>

                    <div className="relative px-3.5 pb-3.5 -mt-6 flex items-end gap-3">
                      {slot.profile?.avatarUrl ? (
                        <img
                          src={apiUrl(slot.profile.avatarUrl)}
                          alt={slot.profile.nickname}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="h-12 w-12 shrink-0 rounded-xl object-cover border-2 border-[#0E1326] bg-[#080B16]"
                        />
                      ) : (
                        <div className="h-12 w-12 shrink-0 rounded-xl border-2 border-[#0E1326] bg-[#131A35] flex items-center justify-center text-xs font-bold text-[#94A3B8]">
                          FF
                        </div>
                      )}
                      <div className="min-w-0 flex-1 pt-1">
                        {slot.loading ? (
                          <div className="flex items-center gap-1.5 text-xs text-[#94A3B8]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00E5FF]" />
                            <span>{isAr ? 'جاري الجلب...' : isFr ? 'Chargement...' : 'Loading...'}</span>
                          </div>
                        ) : slot.profile ? (
                          <>
                            <div className="text-sm font-bold text-[#F8FAFC] truncate">
                              {slot.profile.nickname}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-[#94A3B8] truncate">
                              UID: {slot.profile.uid}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-xs font-bold text-red-300 truncate">
                              UID: {slot.uid}
                            </div>
                            <div className="text-[11px] text-red-300/90 line-clamp-2">
                              {slot.error || txt.fetchFailed}
                            </div>
                            <button
                              type="button"
                              disabled={slot.loading}
                              onClick={() => void fetchSingleSlot(slot)}
                              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#00E5FF] hover:underline disabled:opacity-50 cursor-pointer"
                            >
                              <RefreshCw className={`h-3 w-3 ${slot.loading ? 'animate-spin' : ''}`} />
                              <span>{txt.retry}</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Independent error notice if some failed */}
            {!anyLoading && slots.some((s) => s.error) && fetchedCount > 0 && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {isAr
                    ? 'تعذّر جلب أحد الحسابات، وتم عرض بيانات الحسابات المتاحة بنجاح مع إمكانية إعادة المحاولة.'
                    : isFr
                    ? 'Un compte n’a pas pu être chargé. Les comptes disponibles sont affichés avec possibilité de réessayer.'
                    : 'One or more accounts failed to load. Available accounts are still shown with independent retry.'}
                </span>
              </div>
            )}

            {/* Fair Overall Comparison Summary (declared numeric metrics only) */}
            {!anyLoading && fetchedCount >= 2 && (() => {
              const comparableRows = COMPARISON_ROWS.filter(
                (r) => r.numericCompare === 'higher_is_better' && r.getNumeric
              );
              const winCounts = new Map<string, number>();
              slots.forEach((s) => winCounts.set(s.id, 0));
              let evaluatedCount = 0;
              let tiesCount = 0;
              let unavailableCount = 0;

              for (const row of comparableRows) {
                const entries = slots
                  .filter((s) => Boolean(s.profile))
                  .map((s) => ({ id: s.id, val: row.getNumeric!(s.profile!) }));
                const validEntries = entries.filter(
                  (e): e is { id: string; val: number } => e.val !== null
                );
                unavailableCount += entries.length - validEntries.length;
                if (validEntries.length < 2) continue;

                evaluatedCount += 1;
                const maxVal = Math.max(...validEntries.map((e) => e.val));
                const leaders = validEntries.filter((e) => e.val === maxVal);
                if (leaders.length === 1) {
                  winCounts.set(leaders[0].id, (winCounts.get(leaders[0].id) || 0) + 1);
                } else {
                  tiesCount += 1;
                }
              }

              return (
                <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#0E1326] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
                      {isAr
                        ? 'الملخص العام للمقارنة (بناءً على معايير رقمية معلنة فقط)'
                        : isFr
                        ? 'Résumé global (critères numériques déclarés uniquement)'
                        : 'Overall Summary (Declared Numeric Criteria Only)'}
                    </h4>
                    <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                      {isAr
                        ? `مؤشرات قابلة للمقارنة: ${evaluatedCount} · تعادلات: ${tiesCount} · غير متوفر: ${unavailableCount}`
                        : isFr
                        ? `Métriques comparées : ${evaluatedCount} · Égalités : ${tiesCount} · N/A : ${unavailableCount}`
                        : `Compared metrics: ${evaluatedCount} · Ties: ${tiesCount} · N/A cells: ${unavailableCount}`}
                    </span>
                  </div>

                  {evaluatedCount > 0 ? (
                    <div className={`grid grid-cols-1 gap-2.5 ${slots.length >= 3 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2'}`}>
                      {slots.map((slot, idx) => {
                        if (!slot.profile) return null;
                        const leads = winCounts.get(slot.id) || 0;
                        const ratio = Math.round((leads / evaluatedCount) * 100);
                        return (
                          <div
                            key={slot.id}
                            className="rounded-xl border border-white/10 bg-[#080B16] p-3 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className={`text-xs font-bold truncate ${SLOT_COLORS[idx % SLOT_COLORS.length]}`}>
                                {slot.profile.nickname}
                              </span>
                              <span className="text-xs font-mono-tabular font-bold text-[#F8FAFC] shrink-0">
                                {leads}/{evaluatedCount}
                              </span>
                            </div>
                            <progress
                              max={100}
                              value={ratio}
                              aria-label={`${slot.profile.nickname} ${leads}/${evaluatedCount}`}
                              className="block h-1.5 w-full overflow-hidden rounded-full bg-white/10 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-[#00E5FF] [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-[#00E5FF]"
                            />
                            <div className="text-[10px] text-[#94A3B8]">
                              {isAr
                                ? `يتفوّق في ${leads} من أصل ${evaluatedCount} معياراً رقمياً`
                                : isFr
                                ? `En tête sur ${leads} / ${evaluatedCount} critères`
                                : `Leads ${leads} of ${evaluatedCount} comparable stats`}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[#94A3B8]">
                      {isAr
                        ? 'لا توجد بيانات رقمية مشتركة كافية لإصدار ملخص تفوّق عادل بين الحسابات.'
                        : isFr
                        ? 'Pas assez de données numériques communes pour un résumé équitable.'
                        : 'Insufficient shared numeric data to produce a fair summary between accounts.'}
                    </p>
                  )}

                  <p className="text-[10px] text-[#94A3B8]">
                    {isAr
                      ? 'المعايير المحتسبة: المستوى، الإعجابات، نقاط BR، نجوم CS، الخبرة، مستوى وأعضاء النقابة، شارات Booyah Pass، مستوى Prime، نقاط السمعة (عند توفرها للاعبين معاً). لا يتم تقييم الصور أو اختلاق نقاط.'
                      : isFr
                      ? 'Critères pris en compte : Niveau, Likes, Points BR, Étoiles CS, EXP, Guilde, Badges Booyah Pass, Prime, Score de crédit (si présents pour au moins 2 joueurs).'
                      : 'Counted metrics: Level, Likes, BR Points, CS Stars, EXP, Guild Level & Members, Booyah Pass Badges, Prime Level, Credit Score (only when available for at least 2 players). No image rating or invented scores.'}
                  </p>
                </div>
              );
            })()}

            {/* Comparison Table */}
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#0B1020]">
              <table className="w-full text-start border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1529] text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    <th className="py-3 px-3.5 text-start font-bold min-w-[160px] sticky start-0 bg-[#0E1529] z-10">
                      {txt.statCol}
                    </th>
                    {slots.map((slot, idx) => (
                      <th
                        key={slot.id}
                        className={`py-3 px-3.5 text-start font-bold min-w-[140px] ${SLOT_COLORS[idx % SLOT_COLORS.length]}`}
                      >
                        <div className="truncate max-w-[180px]">
                          {slot.profile?.nickname || txt.playerLabel(idx)}
                        </div>
                        <div className="text-[10px] font-mono-tabular font-normal text-[#94A3B8]">
                          {slot.profile?.uid || slot.uid}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono-tabular">
                  {COMPARISON_ROWS.map((row) => {
                    // Determine highest numeric value ONLY when higher_is_better and >= 2 valid numeric values exist and not all tied
                    let maxValue: number | null = null;
                    let hasDistinctValues = false;
                    if (row.numericCompare === 'higher_is_better' && row.getNumeric) {
                      const nums = slots
                        .map((s) => (s.profile ? row.getNumeric!(s.profile) : null))
                        .filter((v): v is number => v !== null);
                      if (nums.length >= 2) {
                        const unique = new Set(nums);
                        if (unique.size > 1) {
                          maxValue = Math.max(...nums);
                          hasDistinctValues = true;
                        }
                      }
                    }

                    return (
                      <tr key={row.key} className="hover:bg-white/[0.025] transition-colors">
                        <td className="py-2.5 px-3.5 font-sans font-semibold text-[#CBD5E1] sticky start-0 bg-[#0B1020] z-10">
                          {row.label[lang] || row.label.en}
                        </td>
                        {slots.map((slot) => {
                          const display = slot.loading
                            ? '...'
                            : slot.profile
                            ? row.format(slot.profile)
                            : 'N/A';
                          const rawNum =
                            hasDistinctValues && slot.profile && row.getNumeric
                              ? row.getNumeric(slot.profile)
                              : null;
                          const isHigher = rawNum !== null && maxValue !== null && rawNum === maxValue;

                          return (
                            <td key={slot.id} className="py-2.5 px-3.5">
                              {display === 'N/A' ? (
                                <span className="text-[#94A3B8]/70">N/A</span>
                              ) : isHigher ? (
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#00FF87]/12 border border-[#00FF87]/35 px-2 py-0.5 font-bold text-[#00FF87]">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>{display}</span>
                                </span>
                              ) : (
                                <span className="text-[#F8FAFC]">{display}</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
              {txt.noteRanks}
            </p>
          </div>
        )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
