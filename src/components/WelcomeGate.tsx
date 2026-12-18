import { useState } from 'react';
import { ArrowLeft, Coins, Dna, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { KRYPTON_HERO_IMAGE_SRC, KryptonHeroShowcase } from './KryptonHeroShowcase.tsx';

interface WelcomeGateProps {
  onEnterPlatform: () => void;
}

export function WelcomeGate({ onEnterPlatform }: WelcomeGateProps) {
  const [bgLoaded, setBgLoaded] = useState(false);

  return (
    <div
      dir="rtl"
      className="relative min-h-dvh w-full overflow-x-clip bg-[#05080B] text-[#F8FAFC] flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10"
    >
      <img
        src={KRYPTON_HERO_IMAGE_SRC}
        alt="KRYPTON FF Space Horizon Backdrop"
        fetchPriority="high"
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setBgLoaded(true)}
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
          bgLoaded ? 'opacity-25' : 'opacity-0'
        }`}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#05080B]/85 via-[#05080B]/75 to-[#05080B]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(0,255,135,0.2),transparent_60%)] pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 max-w-2xl w-full rounded-2xl sm:rounded-3xl border border-[#00FF87]/25 bg-[#070D12]/90 backdrop-blur-md p-5 sm:p-10 text-center shadow-[0_24px_70px_-15px_rgba(0,255,135,0.2)] space-y-6 sm:space-y-7"
      >
        <div className="flex flex-col items-center gap-3 sm:gap-4">
          <div className="w-40 sm:w-52 mx-auto">
            <KryptonHeroShowcase priority />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] sm:text-xs tracking-[0.18em] sm:tracking-[0.24em] text-[#00FF87] font-semibold">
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
          <div className="rounded-xl border border-[#00FF87]/20 bg-[#0A1318]/90 p-3.5 flex items-center gap-2.5">
            <Search className="h-4 w-4 text-[#00FF87] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">فحص حقيقي لـ Free Fire &amp; PUBG</span>
          </div>
          <div className="rounded-xl border border-[#00FF87]/20 bg-[#0A1318]/90 p-3.5 flex items-center gap-2.5">
            <Coins className="h-4 w-4 text-[#D4AF37] shrink-0" />
            <span className="text-[#F8FAFC] font-medium">محافظ نقاط منفصلة + دعوات (+10)</span>
          </div>
          <div className="rounded-xl border border-[#00FF87]/20 bg-[#0A1318]/90 p-3.5 flex items-center gap-2.5">
            <Dna className="h-4 w-4 text-[#00FF87] shrink-0" />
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
