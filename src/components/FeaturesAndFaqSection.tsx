import {
  ArrowRight,
  ChevronDown,
  MessageSquare,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n.ts';
import type { CmsFaqItem } from '../types/krypton.ts';
import { BrandLogo } from './BrandLogo.tsx';
import type { ActiveAppView } from './Navbar.tsx';

interface FeaturesAndFaqSectionProps {
  onSelectView: (view: ActiveAppView) => void;
  showMainFeatures?: boolean;
  faqs?: CmsFaqItem[];
}

type FaqLang = 'en' | 'ar' | 'fr';

interface LocalizedFaqItem {
  q: Record<FaqLang, string>;
  a: Record<FaqLang, string>;
}

const FAQ_UI_COPY: Record<
  FaqLang,
  {
    eyebrow: string;
    heading: string;
    supportPrompt: string;
    ctaLabel: string;
  }
> = {
  en: {
    eyebrow: 'FAQ & SUPPORT DESK',
    heading: 'Answers & Support',
    supportPrompt: 'Need Admin support?',
    ctaLabel: 'Open Support Center',
  },
  ar: {
    eyebrow: 'الأسئلة الشائعة والدعم',
    heading: 'الإجابات والدعم الفني',
    supportPrompt: 'هل تحتاج مساعدة الإدارة؟',
    ctaLabel: 'فتح مركز الشكاوى والدعم',
  },
  fr: {
    eyebrow: 'FAQ & ASSISTANCE',
    heading: 'Réponses & Support',
    supportPrompt: "Besoin d'aide admin ?",
    ctaLabel: 'Ouvrir le support',
  },
};

const FAQS: LocalizedFaqItem[] = [
  {
    q: {
      en: 'Do I ever need to enter my Free Fire or PUBG Mobile password?',
      ar: 'هل أحتاج لإدخال كلمة مرور حساب Free Fire أو PUBG Mobile؟',
      fr: 'Dois-je saisir mon mot de passe Free Fire ou PUBG Mobile ?',
    },
    a: {
      en: 'No. KRYPTON FF never asks for your game password, Facebook/Google login, or OTP. Only your public Player UID is required.',
      ar: 'لا أبداً. منصة KRYPTON FF لا تطلب كلمة مرور اللعبة أو تسجيل الدخول الاجتماعي أو رمز OTP. يكفي فقط معرف اللاعب العام (UID).',
      fr: 'Non. KRYPTON FF ne demande jamais votre mot de passe ni votre code OTP. Seul votre UID public est requis.',
    },
  },
  {
    q: {
      en: 'How does the Increase Likes button inside Free Fire Checker work?',
      ar: 'كيف يعمل زر زيادة الإعجابات داخل فاحص Free Fire؟',
      fr: 'Comment fonctionne le bouton Augmenter les Likes dans le vérificateur ?',
    },
    a: {
      en: 'After inspecting any Free Fire UID, click "❤️ زيادة الإعجابات" next to the result to open the Likes selector (25, 50, or 100 Likes) backed by the live server API.',
      ar: 'بعد فحص حساب Free Fire عبر الـ UID يظهر زر "❤️ زيادة الإعجابات" لفتح نافذة اختيار 25 أو 50 أو 100 إعجاباً مرتبطة بمزوّد API حقيقي وآمن دون نتائج وهمية.',
      fr: 'Après vérification d’un UID Free Fire, cliquez sur "❤️ زيادة الإعجابات" pour choisir 25, 50 ou 100 Likes via notre API sécurisée.',
    },
  },
  {
    q: {
      en: 'How do KRYPTON DNA cards and referral rewards (+10 pts) work?',
      ar: 'كيف تعمل بطاقات KRYPTON DNA ونقاط الإحالة (+10 نقاط)؟',
      fr: 'Comment fonctionnent les cartes KRYPTON DNA et le parrainage ?',
    },
    a: {
      en: 'Each game keeps its own isolated wallet. Share your KRP-XXXXXX referral code to earn +10 points and mint high-resolution KRYPTON DNA cards from verified results.',
      ar: 'لكل لعبة محفظة نقاط مستقلة. شارك رمز الإحالة KRP-XXXXXX لكسب +10 نقاط وإنشاء بطاقات KRYPTON DNA عالية الدقة من النتائج الحقيقية.',
      fr: 'Chaque jeu possède son propre portefeuille. Partagez votre code KRP-XXXXXX pour gagner +10 points et créer des cartes KRYPTON DNA.',
    },
  },
  {
    q: {
      en: 'How can I contact support if an account lookup or likes request fails?',
      ar: 'كيف أتواصل مع الدعم الفني عند وجود مشكلة؟',
      fr: 'Comment contacter le support en cas de problème ?',
    },
    a: {
      en: 'Signed-in players can submit a support ticket from the Complaints section with a CMP-XXXXXX tracking code and receive live notifications when an Admin replies.',
      ar: 'يمكنك إرسال تذكرة من قسم الشكاوى والدعم برقم متابعة CMP-XXXXXX وسيصلك إشعار مباشر فور رد فريق الإدارة.',
      fr: 'Les joueurs connectés peuvent ouvrir un ticket avec code CMP-XXXXXX et recevoir une notification dès la réponse de l’admin.',
    },
  },
];

export function FeaturesAndFaqSection({
  onSelectView,
  showMainFeatures = true,
  faqs,
}: FeaturesAndFaqSectionProps) {
  const { lang, dir } = useI18n();
  const [squadImgError, setSquadImgError] = useState(false);
  const [squadImgLoaded, setSquadImgLoaded] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [faqLang, setFaqLang] = useState<FaqLang>(lang);

  useEffect(() => {
    setFaqLang(lang);
  }, [lang]);

  const faqCopy = FAQ_UI_COPY[faqLang];
  const activeFaqs: LocalizedFaqItem[] =
    faqs && faqs.length > 0 ? faqs.filter((f) => f.active !== false) : FAQS;

  return (
    <>
      {showMainFeatures && (
        <section id="features" className="relative z-10 py-10 sm:py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
            <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/25 bg-[#1F1F1F]">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-7 relative aspect-[16/9] lg:aspect-auto min-h-[220px] sm:min-h-[280px] bg-[#171717] overflow-hidden">
                  {!squadImgError ? (
                    <img
                      src="/src/assets/images/ff_pubg_duo_squad_1797514448522.jpg"
                      alt="Free Fire & PUBG Mobile Unified Duo Squad"
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={() => setSquadImgLoaded(true)}
                      onError={() => setSquadImgError(true)}
                      className={`h-full w-full object-cover object-center transition-opacity duration-300 ${
                        squadImgLoaded ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  ) : (
                    <div className="h-full w-full bg-[radial-gradient(circle_at_45%_45%,rgba(212,175,55,0.2),transparent_60%),#1F1F1F] min-h-[220px]" />
                  )}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#171717]/90 hidden lg:block" />
                </div>

                <div className="lg:col-span-5 min-w-0 p-6 sm:p-10 flex flex-col justify-center gap-4 bg-[#171717]/95">
                  <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
                    {lang === 'ar' ? 'لماذا KRYPTON FF؟' : 'WHY KRYPTON FF'}
                  </p>
                  <h2 className="font-display text-xl sm:text-3xl font-bold text-[#F8FAFC] text-balance break-words">
                    {lang === 'ar'
                      ? 'دقة وموثوقية لبيانات Free Fire وPUBG Mobile'
                      : lang === 'fr'
                      ? 'Précision & Sécurité pour Free Fire et PUBG'
                      : 'Verified Data for Free Fire & PUBG Mobile'}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    {lang === 'ar'
                      ? 'استكشف تفاصيل حسابات الألعاب عبر معرف اللاعب (UID)، أنشئ بطاقات KRYPTON DNA عالية الدقة، واستخدم زر زيادة الإعجابات المباشر داخل فاحص Free Fire بأمان تام.'
                      : 'Inspect player accounts via UID, mint high-resolution KRYPTON DNA cards, and trigger genuine Free Fire Likes boosts right inside the checker.'}
                  </p>
                  <div className="pt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectView('checker')}
                      className="min-h-[42px] rounded-xl bg-[#D4AF37] px-5 py-2.5 text-xs font-bold text-[#171717] hover:bg-[#E5C158] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {lang === 'ar' ? 'فتح فاحص Free Fire' : 'Open FF Checker'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectView('pubg')}
                      className="min-h-[42px] rounded-xl border border-[#D4AF37]/40 bg-[#1F1F1F] px-5 py-2.5 text-xs font-semibold text-[#F5F1E6] hover:border-[#D4AF37] cursor-pointer"
                    >
                      {lang === 'ar' ? 'فحص PUBG Mobile' : 'Check PUBG (/pubg)'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-6 min-w-0 rounded-2xl krypton-surface p-5 sm:p-8 space-y-6">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
                    {lang === 'ar' ? 'قدرات المنصة الأساسية' : 'CORE CAPABILITIES'}
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
                    {lang === 'ar'
                      ? 'نظام مزدوج الألعاب وآمن 100%'
                      : 'Dual-Game Precision & Protection'}
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      01. {lang === 'ar' ? 'فحص Free Fire وPUBG' : 'FF & PUBG UID Checkers'}
                    </div>
                    <p className="text-xs leading-relaxed text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'فحص حقيقي للمستوى والإعجابات والرتب والنقابة والأزياء عبر معرف اللاعب العام بدون كلمة مرور.'
                        : 'Live lookup of level, likes, ranks, guild, and outfits via public Player UID.'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      02. {lang === 'ar' ? 'زر زيادة الإعجابات' : 'In-Checker Likes Boost'}
                    </div>
                    <p className="text-xs leading-relaxed text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'أرسل 25 أو 50 أو 100 إعجاباً مباشرة بعد ظهور نتيجة فحص Free Fire عبر مزود API حقيقي.'
                        : 'Order 25, 50, or 100 Likes right beside the inspected Free Fire result.'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      03. {lang === 'ar' ? 'بطاقات KRYPTON DNA' : 'KRYPTON DNA Cards'}
                    </div>
                    <p className="text-xs leading-relaxed text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'صمّم بطاقة هوية رقمية عالية الدقة مع محافظ نقاط مستقلة ونظام إحالة (+10 نقاط).'
                        : 'Mint HD player DNA certificates with isolated game wallets & +10 pt referrals.'}
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-sm font-semibold text-[#F8FAFC]">
                      04. {lang === 'ar' ? 'دعم فني وتذاكر CMP' : 'Support Tickets'}
                    </div>
                    <p className="text-xs leading-relaxed text-[#94A3B8]">
                      {lang === 'ar'
                        ? 'نظام تذاكر وشكاوى متكامل مع متابعة فورية وإشعارات عند رد فريق الإدارة.'
                        : 'Tracked support tickets with instant AI acknowledgment and admin replies.'}
                    </p>
                  </div>
                </div>
              </div>

              <div
                dir={faqLang === 'ar' ? 'rtl' : 'ltr'}
                className="lg:col-span-6 min-w-0 rounded-2xl krypton-surface-elevated p-5 sm:p-8 space-y-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wider text-[#F5F1E6]">
                      {faqCopy.eyebrow}
                    </p>
                    <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] break-words">
                      {faqCopy.heading}
                    </h3>
                  </div>

                  <div
                    role="group"
                    aria-label="FAQ Language"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#171717] p-1"
                  >
                    {(['ar', 'en', 'fr'] as const).map((langOpt) => (
                      <button
                        key={langOpt}
                        type="button"
                        onClick={() => setFaqLang(langOpt)}
                        aria-pressed={faqLang === langOpt}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                          faqLang === langOpt
                            ? 'bg-[#D4AF37] text-[#171717]'
                            : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {langOpt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {activeFaqs.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    const buttonId = `krypton-faq-trigger-${idx}`;
                    const panelId = `krypton-faq-panel-${idx}`;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-white/10 bg-[#171717] overflow-hidden"
                      >
                        <button
                          id={buttonId}
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={panelId}
                          onClick={() =>
                            setOpenFaqIdx((prev) => (prev === idx ? null : idx))
                          }
                          className={`w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#F8FAFC] hover:text-[#D4AF37] cursor-pointer ${
                            faqLang === 'ar' ? 'text-right' : 'text-left'
                          }`}
                        >
                          <span>{item.q[faqLang]}</span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${
                              isOpen ? 'rotate-180 text-[#D4AF37]' : ''
                            }`}
                          />
                        </button>
                        <div
                          id={panelId}
                          role="region"
                          aria-labelledby={buttonId}
                          aria-hidden={!isOpen}
                          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                            isOpen
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="px-4 pb-3 text-xs leading-relaxed text-[#94A3B8] border-t border-white/10 pt-2.5">
                              {item.a[faqLang]}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                  <span className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
                    <ShieldCheck className="h-4 w-4 text-[#D4AF37]" />
                    <span>{faqCopy.supportPrompt}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectView('complaints')}
                    className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-[#171717] hover:bg-[#E5C158] cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>{faqCopy.ctaLabel}</span>
                    <ArrowRight className={`h-3.5 w-3.5 ${dir === 'rtl' ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <footer className="relative z-10 border-t border-white/10 bg-[#171717]/95 pt-10 pb-[max(5.5rem,calc(4rem+env(safe-area-inset-bottom)))] sm:pb-10 mt-auto">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="sm" showWordmark />
            <p className="text-xs text-[#94A3B8]">
              {lang === 'ar'
                ? 'KRYPTON FF · منصة فحص حسابات Free Fire وPUBG Mobile وبطاقات DNA'
                : 'KRYPTON FF · Free Fire & PUBG Mobile Account Checker & DNA Identity Platform'}
            </p>
            <div className="inline-flex items-center gap-2 text-[11px] text-[#94A3B8]">
              <Smartphone className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>PWA & Mobile Responsive Ready</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
            <button
              type="button"
              onClick={() => onSelectView('home')}
              className="py-1.5 hover:text-[#D4AF37] cursor-pointer"
            >
              {lang === 'ar' ? 'الرئيسية' : 'Home'}
            </button>
            <button
              type="button"
              onClick={() => onSelectView('checker')}
              className="py-1.5 hover:text-[#D4AF37] cursor-pointer"
            >
              {lang === 'ar' ? 'فاحص Free Fire' : 'FF Checker'}
            </button>
            <button
              type="button"
              onClick={() => onSelectView('pubg')}
              className="py-1.5 hover:text-[#D4AF37] cursor-pointer"
            >
              {lang === 'ar' ? 'فاحص PUBG' : 'PUBG (/pubg)'}
            </button>
            <button
              type="button"
              onClick={() => onSelectView('complaints')}
              className="py-1.5 hover:text-[#D4AF37] cursor-pointer"
            >
              {lang === 'ar' ? 'الشكاوى والدعم' : 'Support'}
            </button>
            <button
              type="button"
              onClick={() => onSelectView('account')}
              className="py-1.5 hover:text-[#D4AF37] cursor-pointer"
            >
              {lang === 'ar' ? 'حسابي والإعدادات' : 'My Account'}
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
