import {
  ArrowRight,
  ChevronDown,
  MessageSquare,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useState } from 'react';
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
    heading: 'Answers & Complaints',
    supportPrompt: 'Need Admin support?',
    ctaLabel: 'Open Complaints Center',
  },
  ar: {
    eyebrow: 'الأسئلة الشائعة والدعم',
    heading: 'الإجابات والشكاوى',
    supportPrompt: 'هل تحتاج لدعم الإدارة؟',
    ctaLabel: 'فتح مركز الشكاوى',
  },
  fr: {
    eyebrow: 'FAQ & ASSISTANCE',
    heading: 'Réponses & Réclamations',
    supportPrompt: "Besoin d'aide admin ?",
    ctaLabel: 'Ouvrir les réclamations',
  },
};

const FAQS: LocalizedFaqItem[] = [
  {
    q: {
      en: 'Do I ever need to enter my Free Fire password or OTP?',
      ar: 'هل أحتاج يوماً لإدخال كلمة مرور حساب Free Fire أو رمز OTP؟',
      fr: 'Dois-je saisir mon mot de passe Free Fire ou un code OTP ?',
    },
    a: {
      en: 'No. KRYPTON FF never asks for your Free Fire password, Facebook/Google game login, or OTP. Only your public Free Fire Player UID (6 to 12 digits) is used.',
      ar: 'لا أبداً. منصة KRYPTON FF لا تطلب كلمة مرور Free Fire أو حساب فيسبوك/جوجل للعبة أو رمز OTP. نستخدم فقط معرف اللاعب العام UID (من 6 إلى 12 رقماً).',
      fr: 'Non. KRYPTON FF ne demande jamais votre mot de passe Free Fire, connexion Facebook/Google du jeu ou code OTP. Seul votre UID public Free Fire (6 à 12 chiffres) est utilisé.',
    },
  },
  {
    q: {
      en: 'How do Free Fire and PUBG Mobile point wallets & referrals work?',
      ar: 'كيف تعمل محافظ النقاط ونظام الدعوات لكل من Free Fire وPUBG؟',
      fr: 'Comment fonctionnent les portefeuilles et le parrainage Free Fire / PUBG ?',
    },
    a: {
      en: 'Each player has two completely separate point wallets: a Free Fire wallet and a PUBG Mobile wallet. Points cannot be transferred or mixed between games. Every verified invite via your KRP-XXXXXX referral link awards +10 points to the selected game wallet.',
      ar: 'يمتلك كل لاعب محفظتي نقاط منفصلتين تماماً: محفظة لـ Free Fire ومحفظة لـ PUBG Mobile، ولا يمكن التحويل بينهما. كل دعوة جديدة موثقة عبر رابطك الخاص KRP-XXXXXX تمنح +10 نقاط في المحفظة المختارة.',
      fr: 'Chaque joueur dispose de deux portefeuilles séparés (Free Fire et PUBG Mobile) sans transfert croisé. Chaque parrainage vérifié via votre code KRP-XXXXXX attribue +10 points dans le portefeuille choisi.',
    },
  },
  {
    q: {
      en: 'How do KRYPTON DNA Cards work?',
      ar: 'كيف تعمل بطاقة الهوية الرقمية KRYPTON DNA؟',
      fr: 'Comment fonctionnent les cartes KRYPTON DNA ?',
    },
    a: {
      en: 'After inspecting any real Free Fire or PUBG Mobile account, click "Create KRYPTON DNA Card" to render a 1200×720 PNG card. Points (5 pts default) are deducted atomically from the matching game wallet only after PNG generation is verified.',
      ar: 'بعد فحص أي حساب حقيقي في Free Fire أو PUBG Mobile، اضغط على زر إنشاء بطاقة KRYPTON DNA لتوليد بطاقة PNG احترافية بدقة 1200×720. تُخصم النقاط (5 نقاط) من محفظة نفس اللعبة فقط بعد التحقق من توليد الصورة بنجاح.',
      fr: 'Après avoir inspecté un compte Free Fire ou PUBG Mobile réel, créez votre carte KRYPTON DNA en PNG (1200×720). Les points (5 pts) sont débités uniquement après génération réussie.',
    },
  },
  {
    q: {
      en: 'How do complaints, AI auto-replies, and notifications work?',
      ar: 'كيف تعمل الشكاوى والردود الآلية والإشعارات؟',
      fr: 'Comment fonctionnent les réclamations, réponses IA et notifications ?',
    },
    a: {
      en: 'Registered players can submit a complaint from the Complaints section. Your complaint is saved to the database with a CMP-XXXXXX tracking code and receives an immediate KRYPTON AI receipt message while waiting for the Admin to review and reply directly with a notification to your account.',
      ar: 'يمكن للاعبين المسجلين إرسال شكوى من قسم الشكاوى. يتم حفظ الشكوى في قاعدة البيانات برقم متابعة CMP-XXXXXX مع رد استلام فوري من KRYPTON AI، وعندما يرد المدير يصلك إشعار مباشر داخل حسابك.',
      fr: 'Les joueurs connectés peuvent déposer une réclamation depuis la section Réclamations. Elle est enregistrée avec un code CMP-XXXXXX et reçoit un accusé instantané de KRYPTON AI en attendant la réponse de l’administrateur accompagnée d’une notification sur votre compte.',
    },
  },
  {
    q: {
      en: 'Where can I control the ambient background music?',
      ar: 'أين أجد إعدادات الموسيقى الخلفية؟',
      fr: 'Où puis-je contrôler la musique d’ambiance ?',
    },
    a: {
      en: 'Background music controls (play/pause, track selection, and volume) are located exclusively inside My Account & Settings so gameplay and DNA card generation remain distraction-free.',
      ar: 'أزرار التحكم في الموسيقى الخلفية (تشغيل/إيقاف، اختيار المقطع، ومستوى الصوت) موجودة حصرياً داخل صفحة حسابي والإعدادات فقط.',
      fr: 'Les contrôles de musique d’ambiance (lecture/pause, choix de piste et volume) se trouvent exclusivement dans Mon Compte & Paramètres.',
    },
  },
];

export function FeaturesAndFaqSection({
  onSelectView,
  showMainFeatures = true,
  faqs,
}: FeaturesAndFaqSectionProps) {
  const [squadImgError, setSquadImgError] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [faqLang, setFaqLang] = useState<FaqLang>('en');
  const faqCopy = FAQ_UI_COPY[faqLang];
  const activeFaqs: LocalizedFaqItem[] =
    faqs && faqs.length > 0
      ? faqs.filter((f) => f.active !== false)
      : FAQS;

  return (
    <>
      {showMainFeatures && (
        <>
          <section id="features" className="relative z-10 py-12 sm:py-16">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
              <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#111820]">
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  <div className="lg:col-span-7 relative min-h-[240px]">
                    {!squadImgError ? (
                      <img
                        src="/assets/freefire/ff_esports_bg.jpg"
                        alt="KRYPTON Dual-Game Verification Arena"
                        referrerPolicy="no-referrer"
                        onError={() => setSquadImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-[#111820] min-h-[240px]" />
                    )}
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#090D12]/90 hidden lg:block" />
                  </div>

                  <div className="lg:col-span-5 min-w-0 p-5 sm:p-10 flex flex-col justify-center gap-4 bg-[#090D12]/95">
                    <p className="text-xs font-semibold tracking-wider text-[#9333EA]">
                      WHY CHOOSE KRYPTON
                    </p>
                    <h2 className="font-display text-xl sm:text-3xl font-bold text-[#F8FAFC] text-balance break-words">
                      Unified Free Fire & PUBG Account Intelligence
                    </h2>
                    <p className="text-sm leading-relaxed text-[#94A3B8]">
                      Every service has its own dedicated workspace: inspect Free Fire and PUBG
                      Mobile profiles via live APIs, manage isolated per-game wallets, earn +10
                      points per referral, export 1200×720 KRYPTON DNA cards, or contact support.
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectView('checker')}
                        className="min-h-[42px] rounded-xl bg-[#18B982] px-4 py-2.5 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                      >
                        Free Fire Checker
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectView('pubg')}
                        className="min-h-[42px] rounded-xl border border-amber-400/45 bg-[#111820] px-4 py-2.5 text-xs font-semibold text-amber-300 hover:border-amber-400 cursor-pointer"
                      >
                        PUBG Mobile Checker
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 min-w-0 rounded-2xl krypton-surface p-5 sm:p-8 space-y-6">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-[#18B982]">
                      INDEPENDENT PLATFORM SECTIONS
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
                      Core Safeguards & Capabilities
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        01. Real External API Lookups
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Never fabricates mock player statistics. Displays verified data
                        directly from your configured Free Fire and PUBG Mobile API providers.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        02. Isolated Dual Point Wallets
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Separate atomic server-side ledgers for Free Fire points and PUBG
                        points with referral bonuses (+10 pts) and idempotency protection.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        03. KRYPTON DNA Card Generator
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Generate crisp game-themed 1200×720 PNG player identity certificates
                        stamped with verified certificate codes after real API lookups.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        04. KRYPTON AI & Complaints Desk
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Instant AI confirmation on new complaints, multi-language AI chat
                        grounded in your wallets & referrals, and real-time admin reply alerts.
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  dir={faqLang === 'ar' ? 'rtl' : 'ltr'}
                  className="lg:col-span-5 min-w-0 rounded-2xl krypton-surface-elevated p-4 sm:p-8 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold tracking-wider text-[#22D3EE]">
                        {faqCopy.eyebrow}
                      </p>
                      <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] break-words">
                        {faqCopy.heading}
                      </h3>
                    </div>

                    <div
                      role="group"
                      aria-label="FAQ Language"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#06090D] p-1"
                    >
                      {(['ar', 'en', 'fr'] as const).map((langOpt) => (
                        <button
                          key={langOpt}
                          type="button"
                          onClick={() => setFaqLang(langOpt)}
                          aria-pressed={faqLang === langOpt}
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase transition-colors cursor-pointer ${
                            faqLang === langOpt
                              ? 'bg-[#18B982] text-[#06090D]'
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
                          className="rounded-xl border border-white/10 bg-[#06090D] overflow-hidden"
                        >
                          <button
                            id={buttonId}
                            type="button"
                            aria-expanded={isOpen}
                            aria-controls={panelId}
                            onClick={() =>
                              setOpenFaqIdx((prev) => (prev === idx ? null : idx))
                            }
                            className={`w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-[#F8FAFC] hover:text-[#18B982] cursor-pointer ${
                              faqLang === 'ar' ? 'text-right' : 'text-left'
                            }`}
                          >
                            <span>{item.q[faqLang]}</span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-[#18B982]' : ''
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
                      <ShieldCheck className="h-4 w-4 text-[#18B982]" />
                      <span>{faqCopy.supportPrompt}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectView('complaints')}
                      className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>{faqCopy.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="relative z-10 border-t border-white/10 bg-[#06090D]/95 pt-10 pb-[max(6rem,calc(4.5rem+env(safe-area-inset-bottom)))] sm:pb-10 mt-auto">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="sm" showWordmark />
            <p className="text-xs text-[#94A3B8]">
              UNLOCK YOUR GAMING IDENTITY · Free Fire & PUBG Mobile Account Checker &
              KRYPTON DNA Platform
            </p>
            <div className="inline-flex items-center gap-2 text-[11px] text-[#94A3B8]">
              <Smartphone className="h-3.5 w-3.5 text-[#18B982]" />
              <span>Capacitor Android APK Ready (capacitor.config.json)</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:gap-5 text-xs text-[#94A3B8]">
            <button
              type="button"
              onClick={() => onSelectView('home')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onSelectView('checker')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              Free Fire Checker
            </button>
            <button
              type="button"
              onClick={() => onSelectView('pubg')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              PUBG Mobile Checker
            </button>
            <button
              type="button"
              onClick={() => onSelectView('gallery')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={() => onSelectView('complaints')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              Complaints
            </button>
            <button
              type="button"
              onClick={() => onSelectView('account')}
              className="py-1.5 hover:text-[#F8FAFC] cursor-pointer"
            >
              Settings & Wallets
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
