import {
  ArrowRight,
  ChevronDown,
  MessageSquare,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useState } from 'react';
import { BrandLogo } from './BrandLogo.tsx';
import type { ActiveAppView } from './Navbar.tsx';

interface FeaturesAndFaqSectionProps {
  onOpenAdmin: () => void;
  onSelectView: (view: ActiveAppView) => void;
  showMainFeatures?: boolean;
}

const FAQS = [
  {
    q: 'Do I ever need to enter my Free Fire password or OTP?',
    a: 'No. KRYPTON FF never asks for your Free Fire password, Facebook/Google game login, or OTP. Only your public Free Fire Player UID (8 to 12 digits) is used.',
  },
  {
    q: 'How does Flexy Ooredoo payment work?',
    a: 'Select your Free Fire Diamond pack (starting at 100 Diamonds for 270 DZD), transfer the exact DZD amount via Flexy Ooredoo to our merchant number, and submit your transaction reference or receipt screenshot. Our admin manually verifies every payment before approving and delivering diamonds.',
  },
  {
    q: 'How do complaints, AI auto-replies, and notifications work?',
    a: 'Registered players can submit a complaint from the Complaints section. Your complaint is saved to the database with a CMP-XXXXXX tracking code and receives an immediate KRYPTON AI receipt message while waiting for the Admin to review and reply directly with a notification to your account.',
  },
  {
    q: 'Can I compile KRYPTON FF into an Android APK?',
    a: 'Yes. The repository includes Capacitor Android configuration, Gradle sync scripts, and build instructions in README.md so you can compile an installable Android APK using Android Studio.',
  },
];

export function FeaturesAndFaqSection({
  onOpenAdmin,
  onSelectView,
  showMainFeatures = true,
}: FeaturesAndFaqSectionProps) {
  const [squadImgError, setSquadImgError] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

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
                        alt="Official Garena Free Fire Esports Stage"
                        referrerPolicy="no-referrer"
                        onError={() => setSquadImgError(true)}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-[#111820] min-h-[240px]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#090D12]/90 hidden lg:block" />
                  </div>

                  <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center gap-4 bg-[#090D12]/95">
                    <p className="text-xs font-semibold tracking-wider text-[#9333EA]">
                      WHY CHOOSE KRYPTON FF
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F8FAFC] text-balance">
                      Built for Algerian Free Fire Players
                    </h2>
                    <p className="text-sm leading-relaxed text-[#94A3B8]">
                      Each service has its own dedicated workspace: inspect UIDs via real API,
                      choose DZD packs starting at 100 Diamonds for 270 DZD, pay via Flexy
                      Ooredoo, explore official Free Fire media, or open a tracked complaint.
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectView('checker')}
                        className="rounded-xl border border-white/15 bg-[#111820] px-4 py-2.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#18B982] cursor-pointer"
                      >
                        Open Account Checker
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectView('topup')}
                        className="rounded-xl bg-[#18B982] px-4 py-2.5 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                      >
                        View DZD Packs
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-2xl krypton-surface p-6 sm:p-8 space-y-6">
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
                        01. Real External UID Lookup
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Never fabricates mock player statistics. Displays verified data
                        directly from your configured external Free Fire API provider.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        02. Transparent Manual Verification
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Orders stay in Awaiting Verification and are approved manually by
                        our single administrator after inspecting your Flexy proof.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        03. Persistent Secure Sessions & OAuth
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Email verification, password recovery, Google & TikTok OAuth, and
                        HttpOnly cookie sessions keep signed-in players logged in across
                        visits.
                      </p>
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-sm font-semibold text-[#F8FAFC]">
                        04. KRYPTON AI & Complaints Desk
                      </div>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        Instant AI confirmation on new complaints, multi-language AI chat
                        grounded in your own orders, and real-time notifications on admin
                        replies.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-2xl krypton-surface-elevated p-6 sm:p-8 space-y-5">
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-[#22D3EE]">
                      FAQ & SUPPORT DESK
                    </p>
                    <h3 className="mt-1 font-display text-2xl font-bold text-[#F8FAFC]">
                      Answers & Complaints
                    </h3>
                  </div>

                  <div className="space-y-2.5">
                    {FAQS.map((item, idx) => {
                      const isOpen = openFaqIdx === idx;
                      return (
                        <div
                          key={item.q}
                          className="rounded-xl border border-white/10 bg-[#06090D] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs font-semibold text-[#F8FAFC] hover:text-[#18B982] cursor-pointer"
                          >
                            <span>{item.q}</span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#94A3B8] transition-transform ${
                                isOpen ? 'rotate-180 text-[#18B982]' : ''
                              }`}
                            />
                          </button>
                          {isOpen && (
                            <div className="px-4 pb-3 text-xs leading-relaxed text-[#94A3B8] border-t border-white/10 pt-2.5">
                              {item.a}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                    <span className="inline-flex items-center gap-2 text-xs text-[#94A3B8]">
                      <ShieldCheck className="h-4 w-4 text-[#18B982]" />
                      <span>Need Admin support?</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectView('complaints')}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#18B982] px-4 py-2 text-xs font-bold text-[#06090D] hover:bg-[#1fd195] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Open Complaints Center</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </>
      )}

      <footer className="relative z-10 border-t border-white/10 bg-[#06090D]/95 py-10 mt-auto">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="sm" showWordmark />
            <p className="text-xs text-[#94A3B8]">
              UNLOCK YOUR GAMING IDENTITY · Free Fire Account Checker & Flexy
              Ooredoo Top-Up · Algeria
            </p>
            <div className="inline-flex items-center gap-2 text-[11px] text-[#94A3B8]">
              <Smartphone className="h-3.5 w-3.5 text-[#18B982]" />
              <span>Capacitor Android APK Ready (capacitor.config.json)</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#94A3B8]">
            <button
              type="button"
              onClick={() => onSelectView('home')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => onSelectView('checker')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Account Checker
            </button>
            <button
              type="button"
              onClick={() => onSelectView('topup')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Diamond Top-Up
            </button>
            <button
              type="button"
              onClick={() => onSelectView('payment')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Flexy Payment
            </button>
            <button
              type="button"
              onClick={() => onSelectView('gallery')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Gallery
            </button>
            <button
              type="button"
              onClick={() => onSelectView('complaints')}
              className="hover:text-[#F8FAFC] cursor-pointer"
            >
              Complaints
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[#18B982] hover:underline cursor-pointer"
            >
              Single Admin
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
