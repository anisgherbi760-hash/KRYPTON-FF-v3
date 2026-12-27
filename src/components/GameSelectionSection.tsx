import { ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../lib/i18n.ts';
import type { PublicAppConfig } from '../types/krypton.ts';

interface GameSelectionSectionProps {
  publicConfig?: PublicAppConfig | null;
  onSelectFreeFire: () => void;
  onSelectPubg: () => void;
}

export function GameSelectionSection({
  publicConfig,
  onSelectFreeFire,
  onSelectPubg,
}: GameSelectionSectionProps) {
  const { lang } = useI18n();
  const isRtl = lang === 'ar';
  const DirectionArrow = isRtl ? ArrowLeft : ArrowRight;

  const [ffBgError, setFfBgError] = useState(false);
  const [ffBgLoaded, setFfBgLoaded] = useState(false);
  const [ffCharError, setFfCharError] = useState(false);
  const [ffCharLoaded, setFfCharLoaded] = useState(false);
  const [pubgBgError, setPubgBgError] = useState(false);
  const [pubgBgLoaded, setPubgBgLoaded] = useState(false);

  const heading =
    lang === 'ar'
      ? 'اختر لعبتك — خدمات مستقلة لكل لعبة'
      : lang === 'fr'
      ? 'Choisissez votre jeu — Services dédiés'
      : 'SELECT YOUR GAME — INDEPENDENT TOOLS';

  const ffDisabled = publicConfig?.freeFireEnabled === false;
  const pubgDisabled = publicConfig?.pubgEnabled === false;

  const subheading =
    lang === 'ar'
      ? 'نظامان منفصلان تماماً: فحص حسابات Free Fire من جهة، وفحص حسابات PUBG Mobile من جهة أخرى عبر مزوّد خارجي.'
      : lang === 'fr'
      ? 'Deux systèmes totalement séparés : vérificateur Free Fire d’un côté et PUBG Mobile de l’autre via un fournisseur externe.'
      : 'Two isolated checkers: Free Fire account lookup & PUBG Mobile lookup powered by external providers.';

  return (
    <section className="relative z-10 py-6 sm:py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-5 flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#00E5FF]">
              {lang === 'ar'
                ? 'بوابة الألعاب · KRYPTON'
                : lang === 'fr'
                ? 'HUB MULTI-JEUX · KRYPTON'
                : 'GAME SELECTION HUB · KRYPTON'}
            </p>
            <h2 className="mt-1 font-display text-xl sm:text-3xl font-bold text-[#F8FAFC] text-balance">
              {heading}
            </h2>
          </div>
          <p className="max-w-xl text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
            {subheading}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Card 1: FREE FIRE */}
          <article className="group relative overflow-hidden rounded-2xl border border-[#00E5FF]/30 bg-[#0E1326] flex flex-col justify-between min-h-[290px] sm:min-h-[320px] transition-all hover:border-[#00E5FF]/80 hover:shadow-[0_18px_48px_-16px_rgba(0,229,255,0.35)]">
            {!ffBgError && (
              <picture className="pointer-events-none absolute inset-0 block h-full w-full">
                <source
                  type="image/avif"
                  srcSet="/assets/freefire/ff_event_1-480.avif 480w, /assets/freefire/ff_event_1-720.avif 720w, /assets/freefire/ff_event_1.avif 1280w"
                  sizes="(max-width: 639px) 92vw, (max-width: 767px) 95vw, 48vw"
                />
                <img
                  src="/assets/freefire/ff_event_1.webp"
                  srcSet="/assets/freefire/ff_event_1-480.webp 480w, /assets/freefire/ff_event_1-720.webp 720w, /assets/freefire/ff_event_1.webp 1280w"
                  sizes="(max-width: 639px) 92vw, (max-width: 767px) 95vw, 48vw"
                  width={1280}
                  height={720}
                  alt="Free Fire battleground visual"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onLoad={() => setFfBgLoaded(true)}
                  onError={() => setFfBgError(true)}
                  className={`h-full w-full object-cover transition-[opacity,transform] duration-500 group-hover:scale-105 ${
                    ffBgLoaded ? 'opacity-35' : 'opacity-0'
                  }`}
                />
              </picture>
            )}
            {!ffCharError && (
              <img
                src="/assets/freefire/ff_char_1.webp"
                width={220}
                height={394}
                alt="Free Fire character artwork"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setFfCharLoaded(true)}
                onError={() => setFfCharError(true)}
                className={`pointer-events-none absolute bottom-0 ltr:right-2 rtl:left-2 h-44 sm:h-52 w-auto object-contain transition-[opacity,transform] duration-500 group-hover:scale-105 ${
                  ffCharLoaded ? 'opacity-45 sm:opacity-75' : 'opacity-0'
                }`}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/80 to-[#9333EA]/20" />

            <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#00E5FF]/40 bg-[#00E5FF]/12 px-2.5 py-1 text-xs font-bold text-[#00E5FF]">
                  <img
                    src="/assets/freefire/ff_app_icon.webp"
                    alt="Free Fire icon"
                    width={20}
                    height={20}
                    loading="lazy"
                    decoding="async"
                    className="h-5 w-5 rounded object-cover shrink-0"
                  />
                  <span>FREE FIRE</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                  {publicConfig?.freeFireApiConfigured
                    ? lang === 'ar'
                      ? 'متصل · API نشط'
                      : 'API ONLINE'
                    : lang === 'ar'
                    ? 'في وضع الاستعداد'
                    : 'STANDBY'}
                </span>
              </div>

              <div className="max-w-md space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
                  FREE FIRE
                </h3>
                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                  {lang === 'ar'
                    ? 'فحص حساب Free Fire عبر UID، عرض المستوى والرتبة والنقابة وإنشاء بطاقة KRYPTON DNA الاحترافية.'
                    : lang === 'fr'
                    ? 'Vérifiez votre compte Free Fire par UID (niveau, rang, guilde) et créez votre carte KRYPTON DNA.'
                    : 'Inspect Free Fire player profiles by UID, check rank & guild stats, and generate your KRYPTON DNA card.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#00E5FF]" />
                  <span>
                    {ffDisabled
                      ? lang === 'ar'
                        ? 'متوقف مؤقتاً من الإدارة'
                        : 'Temporarily Disabled'
                      : lang === 'ar'
                      ? 'مسار مستقل لـ Free Fire'
                      : lang === 'fr'
                      ? 'Système Free Fire dédié'
                      : 'Dedicated Free Fire Engine'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onSelectFreeFire}
                  className="krypton-btn-neon inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <span>
                    {lang === 'ar'
                      ? 'فتح فاحص Free Fire'
                      : lang === 'fr'
                      ? 'Ouvrir Free Fire'
                      : 'OPEN FREE FIRE'}
                  </span>
                  <DirectionArrow className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>
          </article>

          {/* Card 2: PUBG MOBILE */}
          <article className="group relative overflow-hidden rounded-2xl border border-[#9333EA]/35 bg-[#0E1326] flex flex-col justify-between min-h-[290px] sm:min-h-[320px] transition-all hover:border-[#FF3D9A]/70 hover:shadow-[0_18px_48px_-16px_rgba(147,51,234,0.40)]">
            {!pubgBgError && (
              <picture className="pointer-events-none absolute inset-0 block h-full w-full">
                <source
                  type="image/avif"
                  srcSet="/assets/pubg/pubg_official_1-480.avif 480w, /assets/pubg/pubg_official_1-720.avif 720w, /assets/pubg/pubg_official_1.avif 1280w"
                  sizes="(max-width: 639px) 92vw, (max-width: 767px) 95vw, 48vw"
                />
                <img
                  src="/assets/pubg/pubg_official_1.webp"
                  srcSet="/assets/pubg/pubg_official_1-480.webp 480w, /assets/pubg/pubg_official_1-720.webp 720w, /assets/pubg/pubg_official_1.webp 1280w"
                  sizes="(max-width: 639px) 92vw, (max-width: 767px) 95vw, 48vw"
                  width={1280}
                  height={720}
                  alt="PUBG Mobile artwork"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onLoad={() => setPubgBgLoaded(true)}
                  onError={() => setPubgBgError(true)}
                  className={`h-full w-full object-cover object-center transition-[opacity,transform] duration-500 group-hover:scale-105 ${
                    pubgBgLoaded ? 'opacity-40' : 'opacity-0'
                  }`}
                />
              </picture>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/78 to-[#2563EB]/20" />

            <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#9333EA]/45 bg-[#9333EA]/20 px-2.5 py-1 text-xs font-bold text-[#E9D5FF]">
                  <img
                    src="/assets/pubg/pubg_app_icon.webp"
                    alt="PUBG Mobile icon"
                    width={20}
                    height={20}
                    loading="lazy"
                    decoding="async"
                    className="h-5 w-5 rounded object-cover shrink-0"
                  />
                  <span>PUBG MOBILE</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                  {publicConfig?.pubgApiConfigured
                    ? lang === 'ar'
                      ? 'متصل · API نشط'
                      : 'API ONLINE'
                    : lang === 'ar'
                    ? 'في وضع الاستعداد'
                    : 'STANDBY'}
                </span>
              </div>

              <div className="max-w-md space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
                  PUBG MOBILE
                </h3>
                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                  {lang === 'ar'
                    ? 'صفحة مستقلة لفحص حسابات PUBG Mobile عبر Player ID وعرض الرتبة والكلان والإحصائيات من المزوّد الخارجي.'
                    : lang === 'fr'
                    ? 'Page dédiée pour inspecter les comptes PUBG Mobile par Player ID : rang, clan et statistiques.'
                    : 'Dedicated checker for PUBG Mobile Player IDs displaying rank, clan info, and provider statistics.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#C084FC]" />
                  <span>
                    {pubgDisabled
                      ? lang === 'ar'
                        ? 'متوقف مؤقتاً من الإدارة'
                        : 'Temporarily Disabled'
                      : lang === 'ar'
                      ? 'نظام API مستقل لـ PUBG'
                      : lang === 'fr'
                      ? 'API PUBG indépendante'
                      : 'Independent PUBG API'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onSelectPubg}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#9333EA] to-[#FF3D9A] px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#F8FAFC] hover:brightness-110 transition-all shadow-[0_10px_24px_-8px_rgba(255,61,154,0.45)] cursor-pointer"
                >
                  <span>
                    {lang === 'ar'
                      ? 'فحص حساب PUBG Mobile'
                      : lang === 'fr'
                      ? 'Ouvrir PUBG Mobile'
                      : 'CHECK PUBG ACCOUNT'}
                  </span>
                  <DirectionArrow className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
