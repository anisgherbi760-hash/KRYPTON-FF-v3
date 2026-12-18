import { CheckCircle2, Crosshair, Dna, Heart, Search, ShieldCheck, Sparkles } from 'lucide-react';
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
  const { t, lang } = useI18n();

  const eyebrow = content?.heroEyebrow?.trim() || t.hero.eyebrow;
  const customPrefix = content?.heroTitlePrefix?.trim();
  const customHighlight = content?.heroTitleHighlight?.trim();
  const subtitle =
    content?.heroSubtitle?.trim() ||
    (lang === 'en'
      ? 'Discover every detail of your Free Fire account. Explore player statistics, account creation date, last login, equipped items, outfits, and more with KRYPTON FF.'
      : t.hero.subtitle);
  const pubgEnabled = publicConfig?.pubgEnabled !== false;

  const isDefaultEnHeadline = lang === 'en' && !customPrefix && !customHighlight;
  const titlePrefix = customPrefix || t.hero.titlePrefix;
  const titleHighlight = customHighlight || t.hero.titleHighlight;

  return (
    <section id="home" className="relative z-10 overflow-hidden pt-8 pb-10 sm:pt-12 sm:pb-14">
      {/* Subtle Futuristic Ambient Glow Orbs */}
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Primary Value Proposition */}
          <div className="krypton-hero-enter lg:col-span-7 min-w-0 relative overflow-hidden flex flex-col justify-between rounded-2xl krypton-surface-elevated p-6 sm:p-10">
            {/* Subtle cyber grid inside card */}
            <div
              aria-hidden="true"
              className="krypton-grid-overlay pointer-events-none absolute inset-0 opacity-60"
            />

            <div className="relative z-10 space-y-6">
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

              <h1 className="font-display text-[clamp(2rem,5vw,3.85rem)] font-black leading-[1.08] tracking-tight text-balance break-words">
                {isDefaultEnHeadline ? (
                  <>
                    <span className="text-[#F8FAFC] block">UNLOCK YOUR</span>
                    <span className="inline-flex flex-wrap items-baseline gap-x-3">
                      <span className="krypton-gradient-purple-blue">GAMING</span>
                      <span className="krypton-neon-cyan-glow">IDENTITY</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-[#F8FAFC]">{titlePrefix}</span>{' '}
                    <span className="krypton-gradient-cyan-purple">{titleHighlight}</span>
                  </>
                )}
              </h1>

              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#CBD5E1]">
                {subtitle}
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  type="button"
                  onClick={onGoToChecker}
                  className="krypton-btn-neon w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl px-7 py-3.5 text-sm font-extrabold tracking-wide uppercase sm:whitespace-nowrap min-h-[50px] cursor-pointer"
                >
                  <Search className="h-4 w-4 shrink-0" />
                  <span>{lang === 'en' ? 'CHECK ACCOUNT' : t.hero.startCheckBtn}</span>
                </button>

                {pubgEnabled && (
                  <button
                    type="button"
                    onClick={onGoToPubg}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#9333EA]/45 bg-[#0E1326]/90 px-5 py-3.5 text-sm font-semibold text-[#F8FAFC] hover:border-[#00E5FF] hover:bg-[#131A35] active:scale-[0.98] transition-all sm:whitespace-nowrap min-h-[50px] cursor-pointer"
                  >
                    <Crosshair className="h-4 w-4 shrink-0 text-[#00E5FF]" />
                    <span>{t.hero.pubgBtn}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative z-10 mt-8 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC]">
                <ShieldCheck className="h-4 w-4 text-[#00E5FF]" />
                {t.hero.safeInstant}
              </span>
              <span aria-hidden="true" className="text-[#9333EA]/60">
                ·
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#9333EA]" />
                {t.hero.realResultsBadge}
              </span>
              <span aria-hidden="true" className="text-[#9333EA]/60">
                ·
              </span>
              <span>{t.hero.packagesBadge}</span>
            </div>
          </div>

          {/* Right/End Arena Visual Showcase */}
          <div className="krypton-hero-enter lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#00E5FF]/30 bg-[#0E1326] min-h-[270px] sm:min-h-[320px] lg:min-h-full shadow-[0_20px_50px_-20px_rgba(0,229,255,0.28)]">
            <img
              src="/assets/freefire/ff_event_1.jpg"
              alt="KRYPTON FF — Free Fire & PUBG Arena Visual"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#080B16] via-[#080B16]/55 to-[#9333EA]/20" />

            <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 space-y-3">
              <div>
                <p className="text-[11px] font-semibold tracking-widest uppercase text-[#00E5FF]">
                  KRYPTON FF · TACTICAL IDENTITY SUITE
                </p>
                <p className="mt-1 font-display text-lg sm:text-xl font-bold text-white">
                  {lang === 'ar'
                    ? 'فحص دقيق للحسابات وبطاقات DNA'
                    : lang === 'fr'
                    ? 'Analyse UID & Cartes KRYPTON DNA'
                    : 'Live UID Inspection & DNA Cards'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[#00E5FF]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#00E5FF]">Free Fire</div>
                  <div className="text-[10px] text-[#CBD5E1]">UID &amp; Gear</div>
                </div>
                <div className="rounded-lg border border-[#9333EA]/40 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#C084FC]">PUBG</div>
                  <div className="text-[10px] text-[#CBD5E1]">/pubg Check</div>
                </div>
                <div className="rounded-lg border border-[#FF3D9A]/35 bg-[#080B16]/85 backdrop-blur-md px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#FF3D9A]">+Likes</div>
                  <div className="text-[10px] text-[#CBD5E1]">25 · 50 · 100</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4-column Highlights Strip */}
        <div className="mt-6 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#00E5FF]/70 hover:border-[#00E5FF]/60 transition-colors">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'فحص الحسابات' : 'Account Lookup'}
            </div>
            <div className="mt-1 text-base font-bold text-[#00E5FF]">
              Free Fire &amp; PUBG
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#9333EA]/80 hover:border-[#9333EA]/70 transition-colors">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'بطاقة الهوية الرقمية' : 'Digital Identity'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Dna className="h-4 w-4 text-[#C084FC] shrink-0" />
              <span>KRYPTON DNA HD</span>
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#FF3D9A]/75 hover:border-[#FF3D9A]/60 transition-colors">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'إضافة داخل الفاحص' : 'In-Checker Boost'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Heart className="h-4 w-4 text-[#FF3D9A] shrink-0" />
              <span>{lang === 'ar' ? 'زيادة الإعجابات (25/50/100)' : 'Likes (25/50/100)'}</span>
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4 border-t-2 border-t-[#2563EB]/80 hover:border-[#2563EB]/70 transition-colors">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'الأمان والخصوصية' : 'Account Safety'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC]">
              {lang === 'ar' ? 'بدون كلمة سر أو OTP' : 'Zero Password Needed'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
