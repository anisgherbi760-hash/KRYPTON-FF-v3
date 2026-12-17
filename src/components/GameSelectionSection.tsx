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
      ? 'نظامان منفصلان تماماً: فحص حسابات Free Fire من جهة، وفحص حسابات PUBG Mobile عبر /pubg من جهة أخرى، مع محفظة نقاط مستقلة لكل لعبة.'
      : lang === 'fr'
      ? 'Deux systèmes totalement séparés : vérificateur Free Fire d’un côté et PUBG Mobile sur /pubg de l’autre, chacun avec son propre portefeuille.'
      : 'Two completely isolated checkers: Free Fire account lookup & PUBG Mobile lookup at /pubg, each with its own independent point wallet.';

  return (
    <section className="relative z-10 py-6 sm:py-8">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-5 flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F5F1E6]">
              {lang === 'ar'
                ? 'بوابة الألعاب الرسمية · KRYPTON'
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
          <article className="group relative overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#171717] flex flex-col justify-between min-h-[280px] sm:min-h-[320px] transition-all hover:border-[#D4AF37]/80 hover:shadow-xl hover:shadow-[#D4AF37]/10">
            {!ffBgError && (
              <img
                src="/assets/freefire/ff_event_1.jpg"
                alt="Free Fire battleground visual"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setFfBgLoaded(true)}
                onError={() => setFfBgError(true)}
                className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 group-hover:scale-105 ${
                  ffBgLoaded ? 'opacity-35' : 'opacity-0'
                }`}
              />
            )}
            {!ffCharError && (
              <img
                src="/assets/freefire/ff_char_1.png"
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
            <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/80 to-[#171717]/50" />

            <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2.5 py-1 text-xs font-bold text-[#D4AF37]">
                  <img
                    src="/assets/freefire/ff_app_icon.png"
                    alt="Free Fire official icon"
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

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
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
                  disabled={ffDisabled}
                  onClick={onSelectFreeFire}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#171717] hover:bg-[#E5C158] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>
                    {ffDisabled
                      ? lang === 'ar'
                        ? 'متوقف مؤقتاً'
                        : 'Disabled'
                      : lang === 'ar'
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
          <article className="group relative overflow-hidden rounded-2xl border border-amber-400/35 bg-[#171717] flex flex-col justify-between min-h-[280px] sm:min-h-[320px] transition-all hover:border-amber-400/80 hover:shadow-xl hover:shadow-amber-400/10">
            {!pubgBgError && (
              <img
                src="/assets/pubg/pubg_official_3.jpg"
                alt="PUBG Mobile official artwork"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onLoad={() => setPubgBgLoaded(true)}
                onError={() => setPubgBgError(true)}
                className={`absolute inset-0 h-full w-full object-cover object-top transition-[opacity,transform] duration-500 group-hover:scale-105 ${
                  pubgBgLoaded ? 'opacity-45' : 'opacity-0'
                }`}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/75 to-[#171717]/45" />

            <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between flex-1 gap-5">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                  <img
                    src="/assets/pubg/pubg_app_icon.png"
                    alt="PUBG Mobile official icon"
                    decoding="async"
                    className="h-5 w-5 rounded object-cover shrink-0"
                  />
                  <span>PUBG MOBILE</span>
                </div>
                <span className="text-[11px] font-mono-tabular text-[#94A3B8]">
                  {publicConfig?.pubgApiConfigured
                    ? publicConfig.pubgActiveProviderName || 'API ONLINE'
                    : '/pubg'}
                </span>
              </div>

              <div className="max-w-md space-y-2">
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#F8FAFC]">
                  PUBG MOBILE
                </h3>
                <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                  {lang === 'ar'
                    ? 'صفحة مستقلة لفحص حسابات PUBG Mobile عبر Player ID وعرض الرتبة والكلان والإحصائيات الحقيقية من المزود.'
                    : lang === 'fr'
                    ? 'Page dédiée /pubg pour inspecter les comptes PUBG Mobile par Player ID : rang, clan et statistiques officielles.'
                    : 'Dedicated /pubg checker for PUBG Mobile Player IDs displaying live rank, clan info, and verified statistics.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                  <span>
                    {pubgDisabled
                      ? lang === 'ar'
                        ? 'متوقف مؤقتاً من الإدارة'
                        : 'Temporarily Disabled'
                      : lang === 'ar'
                      ? 'نظام API مستقل عبر /pubg'
                      : lang === 'fr'
                      ? 'API PUBG indépendante (/pubg)'
                      : 'Independent /pubg API'}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={pubgDisabled}
                  onClick={onSelectPubg}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 min-h-[44px] text-xs sm:text-sm font-bold text-[#171717] hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <span>
                    {pubgDisabled
                      ? lang === 'ar'
                        ? 'متوقف مؤقتاً'
                        : 'Disabled'
                      : lang === 'ar'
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
