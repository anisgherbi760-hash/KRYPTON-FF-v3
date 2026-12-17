import { useState } from 'react';
import { ArrowLeft, Coins, Crosshair, Dna, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandLogo } from './BrandLogo.tsx';

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const [bgLoaded, setBgLoaded] = useState(false);

  return (
    <div
      dir="rtl"
      className="relative min-h-dvh w-full overflow-x-clip bg-[#171717] text-[#F8FAFC] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10"
    >
      <img
        src="/assets/freefire/ff_hero_bg.jpg"
        alt="KRYPTON Gaming Visual"
        fetchPriority="high"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setBgLoaded(true)}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          bgLoaded ? 'opacity-35' : 'opacity-0'
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#171717]/80 via-[#171717]/80 to-[#171717]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(212,175,55,0.2),transparent_60%)] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-2xl w-full rounded-2xl sm:rounded-3xl border border-white/15 bg-[#171717]/90 backdrop-blur-md p-5 sm:p-12 text-center shadow-2xl space-y-6 sm:space-y-8"
      >
        <div className="flex flex-col items-center gap-3 sm:gap-4">
          <div className="rounded-2xl p-1.5 bg-gradient-to-br from-[#D4AF37]/50 via-[#F5F1E6]/25 to-[#D4AF37]/40 shadow-lg">
            <BrandLogo size="xl" showWordmark={false} />
          </div>
          <div className="space-y-1.5">
            <div className="font-display text-2xl sm:text-5xl font-extrabold tracking-wider text-[#F8FAFC]">
              KRYP<span className="text-[#D4AF37]">TON</span>
            </div>
            <p className="text-[11px] sm:text-sm tracking-[0.14em] sm:tracking-[0.22em] text-[#F5F1E6] font-medium">
              UNLOCK YOUR GAMING IDENTITY
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] text-balance">
            منصة KRYPTON المتخصصة في فحص حسابات Free Fire وPUBG Mobile والهوية الرقمية
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed max-w-xl mx-auto">
            تحقق من إحصائيات حسابات Free Fire وPUBG Mobile عبر معرف اللاعب الحقيقي (UID)،
            واجمع النقاط في محافظ منفصلة لكل لعبة، وأنشئ بطاقات KRYPTON DNA الاحترافية.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-right">
          <div className="rounded-xl border border-white/10 bg-[#1F1F1F]/90 p-3.5 flex items-center gap-2.5">
            <Search className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">فحص حقيقي لـ Free Fire &amp; PUBG</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1F1F1F]/90 p-3.5 flex items-center gap-2.5">
            <Coins className="h-4 w-4 text-[#F5F1E6] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">محافظ نقاط منفصلة + دعوات (+10)</span>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#1F1F1F]/90 p-3.5 flex items-center gap-2.5">
            <Dna className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">بطاقات KRYPTON DNA عالية الدقة</span>
          </div>
        </div>

        <div className="pt-2 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={onEnterPlatform}
            className="w-full sm:w-auto sm:min-w-[260px] min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-[#D4AF37] px-5 sm:px-8 py-3.5 sm:py-4 text-base font-extrabold text-[#171717] hover:bg-[#E5C158] transition-colors shadow-lg cursor-pointer"
          >
            <span>دخول إلى المنصة</span>
            <ArrowLeft className="h-5 w-5" />
          </button>
          <p className="text-xs text-[#94A3B8] inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
            <span>آمن 100% · لا يُطلب أبداً كلمة مرور الحساب أو رمز OTP</span>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
