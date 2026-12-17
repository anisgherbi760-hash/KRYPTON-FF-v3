import { ArrowRight, Crosshair, Dna, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../lib/i18n.ts';
import type { PublicAppConfig, WebsiteContentConfig } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface HeroSectionProps {
  onGoToChecker: () => void;
  onGoToPubg: () => void;
  content?: WebsiteContentConfig | null;
  publicConfig?: PublicAppConfig | null;
}

export function HeroSection({
  onGoToChecker,
  onGoToPubg,
  content,
  publicConfig,
}: HeroSectionProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const { t, dir, lang } = useI18n();

  const eyebrow = content?.heroEyebrow?.trim() || t.hero.eyebrow;
  const titlePrefix = content?.heroTitlePrefix?.trim() || t.hero.titlePrefix;
  const titleHighlight =
    content?.heroTitleHighlight?.trim() || t.hero.titleHighlight;
  const subtitle = content?.heroSubtitle?.trim() || t.hero.subtitle;
  const dnaCost = publicConfig?.dnaCardCost ?? 5;
  const referralBonus = publicConfig?.referralBonusPoints ?? 10;

  return (
    <section id="home" className="relative z-10 pt-8 pb-12 sm:pt-12 sm:pb-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {content?.announcementEnabled && content.announcementBanner?.trim() && (
          <div className="mb-5 rounded-xl border border-[#D4AF37]/35 bg-[#1F1F1F]/90 px-4 py-2.5 text-xs sm:text-sm text-[#F8FAFC] flex items-center justify-center text-center">
            {content.announcementBanner}
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Left column: Value proposition and primary actions */}
          <div className="lg:col-span-6 min-w-0 flex flex-col justify-between rounded-2xl krypton-surface-elevated p-5 sm:p-10">
            <div className="space-y-5 sm:space-y-6">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <BrandLogo size="lg" showWordmark={false} />
                <div className="text-xs sm:text-sm text-[#94A3B8] tracking-wide min-w-0">
                  <span>KRYPTON</span>
                  <span className="mx-2 text-white/25" aria-hidden="true">
                    ·
                  </span>
                  <span>{eyebrow}</span>
                </div>
              </div>

              <h1 className="font-display text-[clamp(1.6rem,5.5vw,3.5rem)] font-extrabold leading-[1.12] tracking-tight text-[#F8FAFC] text-balance break-words">
                {titlePrefix}{' '}
                <span className="text-[#D4AF37]">{titleHighlight}</span>
              </h1>

              <p className="max-w-xl text-sm sm:text-lg leading-relaxed text-[#94A3B8]">
                {subtitle}
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                {publicConfig?.freeFireEnabled !== false && (
                  <button
                    type="button"
                    onClick={onGoToChecker}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#D4AF37] px-5 sm:px-6 py-3.5 text-sm font-bold tracking-wide text-[#171717] hover:bg-[#E5C158] transition-colors sm:whitespace-nowrap text-center min-h-[48px] cursor-pointer"
                  >
                    <Search className="h-4 w-4 shrink-0" />
                    <span>{t.hero.checkAccountBtn}</span>
                  </button>
                )}

                {publicConfig?.pubgEnabled !== false && (
                  <button
                    type="button"
                    onClick={onGoToPubg}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl border border-amber-400/45 bg-[#1F1F1F] px-5 sm:px-6 py-3.5 text-sm font-bold tracking-wide text-[#F8FAFC] hover:border-amber-400 hover:bg-[#16202b] transition-colors sm:whitespace-nowrap text-center min-h-[48px] cursor-pointer"
                  >
                    <Crosshair className="h-4 w-4 shrink-0 text-amber-300" />
                    <span>{t.hero.checkPubgBtn}</span>
                    <ArrowRight
                      className={`h-4 w-4 shrink-0 text-[#94A3B8] ${
                        dir === 'rtl' ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC]">
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                {t.hero.safeInstant}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <Dna className="h-3.5 w-3.5 text-[#F5F1E6]" />
                {t.hero.dnaReady}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.hero.dualWalletBadge}</span>
            </div>
          </div>

          {/* Right column: Official Free Fire & Multi-Game Key Visual */}
          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-white/10 bg-[#1F1F1F] min-h-[240px] sm:min-h-[300px] lg:min-h-full">
            {!heroImgError ? (
              <img
                src="/assets/freefire/ff_event_1.jpg"
                alt="KRYPTON Gaming Identity Key Artwork"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="h-full w-full object-cover object-center lg:h-full"
              />
            ) : (
              <div className="h-full w-full min-h-[320px] bg-[radial-gradient(circle_at_65%_35%,rgba(24,185,130,0.28),transparent_60%),linear-gradient(135deg,#171717,#1F1F1F)] flex items-center justify-center p-8">
                <BrandLogo size="xl" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#171717]/90 via-[#171717]/25 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium tracking-wider text-[#F5F1E6]">
                  KRYPTON ENGINE · FREE FIRE & PUBG MOBILE
                </p>
                <p className="mt-1 font-display text-lg sm:text-xl font-bold text-[#F8FAFC]">
                  {lang === 'ar'
                    ? 'بيانات حية من المزوّدين + بطاقات DNA رقمية'
                    : lang === 'fr'
                    ? 'Données API vérifiées + Cartes KRYPTON DNA'
                    : 'Verified Live Account Profiles & KRYPTON DNA'}
                </p>
              </div>
              <div className="hidden sm:block text-right font-mono-tabular text-xs text-[#94A3B8]">
                <div>DNA Card Export</div>
                <div className="text-[#D4AF37] font-semibold">{dnaCost} Points</div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column trust strip below hero split */}
        <div className="mt-6 grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'فحص الألعاب' : 'Dual-Game Checkers'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC]">
              Free Fire · PUBG Mobile
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'المحافظ المستقلة' : 'Isolated Wallets'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC]">
              FF Points · PUBG Points
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'بطاقة الهوية الرقمية' : 'KRYPTON DNA Card'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#D4AF37] font-mono-tabular">
              {dnaCost} pts · 1200×720 PNG
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'نظام الدعوات' : 'Referral Bonus'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F5F1E6] font-mono-tabular">
              +{referralBonus} pts / {lang === 'ar' ? 'إحالة' : 'Invite'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
