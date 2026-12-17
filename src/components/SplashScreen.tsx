import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo.tsx';

export function SplashScreen() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(
      () => setVisible(false),
      prefersReduced ? 120 : 750
    );
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          onClick={() => setVisible(false)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#171717] px-6 cursor-pointer"
          aria-label="Loading KRYPTON FF"
        >
          <div className="flex flex-col items-center text-center gap-5">
            <div className="rounded-2xl p-1 bg-gradient-to-br from-[#D4AF37]/45 via-[#F5F1E6]/25 to-[#D4AF37]/15">
              <BrandLogo size="xl" showWordmark={false} />
            </div>
            <div className="space-y-2">
              <p className="font-display text-2xl font-bold tracking-wider text-white">
                KRYPTON <span className="text-[#D4AF37]">FF</span>
              </p>
              <p className="text-xs tracking-[0.18em] text-[#A3A3A3]">
                FREE FIRE LIKES PLATFORM
              </p>
            </div>
            <div className="w-44 h-1 rounded-full bg-[#1F1F1F] overflow-hidden mt-2">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full bg-gradient-to-r from-[#D4AF37] via-[#F5F1E6] to-[#D4AF37]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
