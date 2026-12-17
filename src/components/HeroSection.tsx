import { ArrowRight, CheckCircle2, Crosshair, Dna, Heart, Search, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../lib/i18n.ts';
import type { PublicAppConfig, WebsiteContentConfig } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';

interface HeroSectionProps {
  onGoToChecker: () => void;
  onGoToPubg: () => void;
  onGoToGallery: () => void;
  content?: WebsiteContentConfig | null;
  publicConfig?: PublicAppConfig | null;
}

export function HeroSection({
  onGoToChecker,
  onGoToPubg,
  onGoToGallery,
  content,
  publicConfig,
}: HeroSectionProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const { t, dir, lang } = useI18n();

  const eyebrow = content?.heroEyebrow?.trim() || t.hero.eyebrow;
  const titlePrefix = content?.heroTitlePrefix?.trim() || t.hero.titlePrefix;
  const titleHighlight = content?.heroTitleHighlight?.trim() || t.hero.titleHighlight;
  const subtitle = content?.heroSubtitle?.trim() || t.hero.subtitle;
  const pubgEnabled = publicConfig?.pubgEnabled !== false;

  return (
    <section id="home" className="relative z-10 pt-7 pb-8 sm:pt-11 sm:pb-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {content?.announcementEnabled && content.announcementBanner?.trim() && (
          <div className="mb-5 rounded-xl border border-[#D4AF37]/35 bg-[#1F1F1F]/90 px-4 py-2.5 text-xs sm:text-sm text-[#F8FAFC] flex items-center justify-center text-center">
            {content.announcementBanner}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Primary Value Proposition */}
          <div className="lg:col-span-7 min-w-0 flex flex-col justify-between rounded-2xl krypton-surface-elevated p-6 sm:p-10">
            <div className="space-y-5">
              <div className="flex items-center gap-3.5 min-w-0">
                <BrandLogo size="lg" showWordmark={false} />
                <div className="text-xs sm:text-sm text-[#94A3B8] tracking-wide min-w-0">
                  <span className="font-semibold text-[#D4AF37]">KRYPTON FF</span>
                  <span className="mx-2 text-white/25" aria-hidden="true">
                    ·
                  </span>
                  <span>{eyebrow}</span>
                </div>
              </div>

              <h1 className="font-display text-[clamp(1.75rem,4.5vw,3.25rem)] font-black leading-[1.16] tracking-tight text-[#F8FAFC] text-balance break-words">
                {titlePrefix}{' '}
                <span className="text-[#D4AF37]">{titleHighlight}</span>
              </h1>

              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#94A3B8]">
                {subtitle}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={onGoToChecker}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#D4AF37] px-6 py-3.5 text-sm font-bold text-[#171717] hover:bg-[#E5C158] active:scale-[0.98] transition-all sm:whitespace-nowrap min-h-[48px] cursor-pointer shadow-lg shadow-[#D4AF37]/15"
                >
                  <Search className="h-4 w-4 shrink-0" />
                  <span>{t.hero.startCheckBtn}</span>
                </button>

                {pubgEnabled && (
                  <button
                    type="button"
                    onClick={onGoToPubg}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#1F1F1F] px-5 py-3.5 text-sm font-semibold text-[#F8FAFC] hover:border-[#D4AF37] hover:bg-[#262626] active:scale-[0.98] transition-all sm:whitespace-nowrap min-h-[48px] cursor-pointer"
                  >
                    <Crosshair className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                    <span>{t.hero.pubgBtn}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onGoToGallery}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#171717]/80 px-5 py-3.5 text-sm font-semibold text-[#F5F1E6] hover:border-[#D4AF37]/50 hover:bg-[#262626] active:scale-[0.98] transition-all sm:whitespace-nowrap min-h-[48px] cursor-pointer"
                >
                  <span>{t.hero.galleryBtn}</span>
                  <ArrowRight
                    className={`h-4 w-4 shrink-0 text-[#D4AF37] ${
                      dir === 'rtl' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="mt-7 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
              <span className="inline-flex items-center gap-1.5 text-[#F8FAFC]">
                <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                {t.hero.safeInstant}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                {t.hero.realResultsBadge}
              </span>
              <span aria-hidden="true">·</span>
              <span>{t.hero.packagesBadge}</span>
            </div>
          </div>

          {/* Right/End Arena Visual Showcase */}
          <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-[#1F1F1F] min-h-[260px] sm:min-h-[300px] lg:min-h-full">
            {!heroImgError ? (
              <img
                src="/assets/freefire/ff_event_1.jpg"
                alt="KRYPTON FF — Free Fire & PUBG Arena Visual"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgError(true)}
                className="h-full w-full object-cover object-center"
              />
            ) : (
              <div className="h-full w-full min-h-[280px] bg-[radial-gradient(circle_at_65%_35%,rgba(212,175,55,0.24),transparent_60%),linear-gradient(135deg,#171717,#1F1F1F)] flex items-center justify-center p-8">
                <BrandLogo size="xl" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-[#171717]/45 to-transparent" />

            <div className="absolute bottom-0 inset-x-0 p-5 sm:p-7 space-y-3">
              <div>
                <p className="text-[11px] font-medium tracking-wider text-[#F5F1E6]">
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
                <div className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/85 px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#D4AF37]">Free Fire</div>
                  <div className="text-[10px] text-[#F5F1E6]/85">UID &amp; Gear</div>
                </div>
                <div className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/85 px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#D4AF37]">PUBG Mobile</div>
                  <div className="text-[10px] text-[#F5F1E6]/85">/pubg Check</div>
                </div>
                <div className="rounded-lg border border-[#D4AF37]/35 bg-[#171717]/85 px-2.5 py-2 text-center">
                  <div className="text-xs font-extrabold text-[#D4AF37]">+Likes &amp; DNA</div>
                  <div className="text-[10px] text-[#F5F1E6]/85">25 · 50 · 100</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4-column Highlights Strip */}
        <div className="mt-6 grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'فحص الحسابات' : 'Account Lookup'}
            </div>
            <div className="mt-1 text-base font-bold text-[#D4AF37]">
              Free Fire &amp; PUBG
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'بطاقة الهوية الرقمية' : 'Digital Identity'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Dna className="h-4 w-4 text-[#D4AF37] shrink-0" />
              <span>KRYPTON DNA HD</span>
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'إضافة داخل الفاحص' : 'In-Checker Boost'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Heart className="h-4 w-4 text-[#D4AF37] shrink-0" />
              <span>{lang === 'ar' ? 'زيادة الإعجابات (25/50/100)' : 'Likes (25/50/100)'}</span>
            </div>
          </div>
          <div className="rounded-xl krypton-surface p-4">
            <div className="text-xs text-[#94A3B8]">
              {lang === 'ar' ? 'الأمان والخصوصية' : 'Account Safety'}
            </div>
            <div className="mt-1 text-base font-semibold text-[#F5F1E6]">
              {lang === 'ar' ? 'بدون كلمة سر أو OTP' : 'Zero Password Needed'}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
