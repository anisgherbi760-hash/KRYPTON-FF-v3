import {
  CheckCircle2,
  Crosshair,
  Dna,
  Palette,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { isFeatureVisibleToUser } from '../lib/featureFlags.ts';
import { useI18n } from '../lib/i18n.ts';
import type { PublicAppConfig, WebsiteContentConfig } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface HeroSectionProps {
  onGoToChecker: () => void;
  onGoToPubg: () => void;
  onGoToStudio: () => void;
  content?: WebsiteContentConfig | null;
  publicConfig?: PublicAppConfig | null;
  isAdmin?: boolean;
  prioritizeHeroImage?: boolean;
}

export function HeroSection({
  onGoToChecker,
  onGoToPubg,
  onGoToStudio,
  content,
  publicConfig,
  isAdmin = false,
  prioritizeHeroImage = true,
}: HeroSectionProps) {
  const { t, lang } = useI18n();
  const showFf = isFeatureVisibleToUser(publicConfig, 'freefire_ui', isAdmin);
  const showPubg = isFeatureVisibleToUser(publicConfig, 'pubg_ui', isAdmin);
  const showDna = isFeatureVisibleToUser(publicConfig, 'dna_card', isAdmin);

  const eyebrow = content?.heroEyebrow?.trim() || t.hero.eyebrow;
  const customPrefix = content?.heroTitlePrefix?.trim();
  const customHighlight = content?.heroTitleHighlight?.trim();
  const subtitle =
    content?.heroSubtitle?.trim() ||
    (lang === 'en'
      ? 'Discover every detail of your Free Fire and PUBG Mobile accounts. Explore player statistics, rank, guild info, equipped items, and HD KRYPTON DNA cards.'
      : t.hero.subtitle);

  return (
    <section id="home" className="relative z-10 overflow-hidden pt-8 pb-10 sm:pt-12 sm:pb-12">
      {/* Original Futuristic Ambient Glow Orbs */}
      <div
        aria-hidden="true"
        className="krypton-orb-float pointer-events-none absolute -top-24 start-[8%] h-72 w-72 rounded-full bg-[#9333EA]/20 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="krypton-orb-float-delayed pointer-events-none absolute top-24 end-[4%] h-80 w-80 rounded-full bg-[#00E5FF]/15 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 start-[42%] h-56 w-56 rounded-full bg-[#FF3D9A]/10 blur-[110px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        {content?.announcementEnabled && content.announcementBanner?.trim() && (
          <div className="mb-6 rounded-xl border border-[#00E5FF]/35 bg-[#0E1326]/90 px-4 py-2.5 text-xs sm:text-sm text-[#F8FAFC] flex items-center justify-center gap-2 text-center shadow-[0_0_24px_-12px_rgba(0,229,255,0.45)]">
            <Sparkles className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
            <span>{content.announcementBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
          {/* Primary Value Proposition — Reorganized Pro Command Layout */}
          <div className="krypton-hero-enter lg:col-span-7 min-w-0 relative overflow-hidden flex flex-col justify-between rounded-2xl krypton-surface-elevated p-6 sm:p-10">
            <div
              aria-hidden="true"
              className="krypton-grid-overlay pointer-events-none absolute inset-0 opacity-60"
            />

            <div className="relative z-10 space-y-6">
              {/* Brand Eyebrow Row */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <BrandLogo size="lg" showWordmark={false} />
                  <div className="text-xs sm:text-sm text-[#94A3B8] tracking-wide min-w-0">
                    <span className="font-bold krypton-gradient-cyan-purple">KRYPTON FF</span>
                    <span className="mx-2 text-white/25" aria-hidden="true">
                      ·
                    </span>
                    <span>{eyebrow}</span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00FF87]/35 bg-[#00FF87]/10 px-3 py-1 text-[11px] font-bold text-[#00FF87]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#00FF87]" />
                  {lang === 'ar' ? 'منصة الألعاب المتكاملة' : lang === 'fr' ? 'Suite Gaming' : 'Gaming Suite'}
                </span>
              </div>

              {/* Headline — second span intentionally lowered with clean vertical breathing room */}
              <h1 className="font-display text-[clamp(2rem,4.9vw,3.75rem)] font-black leading-[1.12] tracking-tight text-balance break-words">
                <span className="block text-[#F8FAFC]">
                  KRYPTON FF
                </span>
                <span className="block mt-3 sm:mt-4 krypton-gradient-cyan-purple">
                  Free Fire & PUBG Account Checker
                </span>
              </h1>

              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#CBD5E1]">
                {subtitle}
              </p>

              {/* Repositioned Action Dock (only active/visible features) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                {showFf && (
                  <button
                    type="button"
                    onClick={onGoToChecker}
                    className="krypton-btn-neon sm:col-span-1 inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-extrabold tracking-wide whitespace-nowrap min-h-[50px] cursor-pointer"
                  >
                    <Search className="h-4 w-4 shrink-0" />
                    <span>{lang === 'en' ? 'Free Fire Check' : t.hero.startCheckBtn}</span>
                  </button>
                )}

                {showPubg && (
                  <button
                    type="button"
                    onClick={onGoToPubg}
                    className="krypton-btn-secondary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold whitespace-nowrap min-h-[50px] cursor-pointer"
                  >
                    <Crosshair className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                    <span>{t.hero.pubgBtn}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#FF3D9A]/40 bg-[#FF3D9A]/10 px-4 py-3.5 text-sm font-semibold text-[#F8FAFC] hover:border-[#FF3D9A] hover:bg-[#FF3D9A]/20 active:scale-[0.98] transition-all whitespace-nowrap min-h-[50px] cursor-pointer"
                >
                  <Palette className="h-4 w-4 shrink-0 text-[#FF3D9A]" />
                  <span>
                    {lang === 'ar' ? 'استوديو الأسماء' : lang === 'fr' ? 'Studio Noms' : 'Name Studio'}
                  </span>
                </button>
              </div>
            </div>

            {/* Bottom Trust Bar */}
            <div className="relative z-10 mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC]">
                <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />
                {t.hero.safeInstant}
              </span>
              <span aria-hidden="true" className="text-[#9333EA]/60">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#C084FC]" />
                {t.hero.realResultsBadge}
              </span>
              <span aria-hidden="true" className="text-[#9333EA]/60">
                ·
              </span>
              <span>{t.hero.packagesBadge}</span>
            </div>
          </div>

          {/* Right/End Static Arena Artwork Showcase — Video stays in WelcomeGate only */}
          <div className="krypton-hero-enter krypton-no-select lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#00E5FF]/30 bg-[#0E1326] min-h-[290px] sm:min-h-[340px] lg:min-h-full shadow-[0_20px_50px_-20px_rgba(0,229,255,0.28)]">
            <img
              src="/assets/freefire/ff_event_1.webp"
              width={1280}
              height={720}
              alt="KRYPTON FF — Free Fire & PUBG Arena Visual"
              loading={prioritizeHeroImage ? 'eager' : 'lazy'}
              fetchPriority={prioritizeHeroImage ? 'high' : 'low'}
              decoding="async"
              draggable={false}
              data-protect-media="true"
              referrerPolicy="no-referrer"
              className="krypton-protect-media h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/55 to-[#9333EA]/20" />
            <div
              aria-hidden="true"
              className="pointer-events-none select-none absolute top-3.5 end-4 font-display text-[10px] font-bold tracking-[0.26em] text-white/30 uppercase"
            >
              KRYPTON FF
            </div>

            <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 space-y-4">
              <div>
                <p className="text-[11px] font-semibold tracking-widest uppercase text-[#00E5FF]">
                  KRYPTON FF · TACTICAL IDENTITY SUITE
                </p>
                <p className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  {lang === 'ar'
                    ? 'فحص دقيق للحسابات، استوديو الأسماء وبطاقات DNA'
                    : lang === 'fr'
                    ? 'Analyse UID, Studio & Cartes KRYPTON DNA'
                    : 'UID Inspection, Studio & DNA Cards'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {showFf && (
                  <button
                    type="button"
                    onClick={onGoToChecker}
                    className="rounded-xl border border-[#00E5FF]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#00E5FF] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-extrabold text-[#00E5FF]">Free Fire</div>
                    <div className="text-[10px] text-[#CBD5E1]">UID &amp; Gear</div>
                  </button>
                )}
                {showPubg && (
                  <button
                    type="button"
                    onClick={onGoToPubg}
                    className="rounded-xl border border-[#9333EA]/40 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#C084FC] transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-extrabold text-[#C084FC]">PUBG</div>
                    <div className="text-[10px] text-[#CBD5E1]">Player ID</div>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToStudio}
                  className="rounded-xl border border-[#FF3D9A]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2.5 text-center hover:border-[#FF3D9A] transition-colors cursor-pointer"
                >
                  <div className="text-xs font-extrabold text-[#FF3D9A]">Studio</div>
                  <div className="text-[10px] text-[#CBD5E1]">Names &amp; Bio</div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Repositioned 4-column Highlights Dock */}
        <div className="mt-6 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {(showFf || showPubg) && (
            <button
              type="button"
              onClick={showFf ? onGoToChecker : onGoToPubg}
              className="text-start rounded-xl krypton-surface p-4 border-t-2 border-t-[#00E5FF]/70 hover:border-[#00E5FF]/60 transition-all cursor-pointer"
            >
              <div className="text-xs text-[#94A3B8]">
                {lang === 'ar' ? 'فحص الحسابات' : 'Account Lookup'}
              </div>
              <div className="mt-1 text-base font-bold text-[#00E5FF] flex items-center gap-1.5">
                <Search className="h-4 w-4 shrink-0" />
                <span>
                  {showFf && showPubg ? 'Free Fire & PUBG' : showFf ? 'Free Fire' : 'PUBG Mobile'}
                </span>
              </div>
            </button>
          )}
          {showDna && (
            <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#9333EA]/80 hover:border-[#9333EA]/70 transition-colors">
              <div className="text-xs text-[#94A3B8]">
                {lang === 'ar' ? 'بطاقة الهوية الرقمية' : 'Digital Identity'}
              </div>
              <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                <Dna className="h-4 w-4 text-[#C084FC] shrink-0" />
                <span>KRYPTON DNA HD</span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onGoToStudio}
            className="text-start rounded-xl krypton-surface p-4 border-t-2 border-t-[#FF3D9A]/75 hover:border-[#FF3D9A]/60 transition-all cursor-pointer"
          >
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'استوديو مجاني' : 'Free Creator Suite'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Palette className="h-4 w-4 text-[#FF3D9A] shrink-0" />
              <span>{lang === 'ar' ? 'زخارف + بايو ملوّن' : 'Names & Color Bios'}</span>
            </div>
          </button>
          <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#2563EB]/80 hover:border-[#2563EB]/70 transition-colors">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'الأمان والخصوصية' : 'Account Safety'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#60A5FA] shrink-0" />
              <span>{lang === 'ar' ? 'بدون كلمة سر أو OTP' : 'Zero Password Needed'}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
