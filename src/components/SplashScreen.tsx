import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { KryptonHeroShowcase } from './KryptonHeroShowcase.tsx';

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
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05080B] px-6 cursor-pointer"
          aria-label="Loading KRYPTON FF"
        >
          <div className="flex flex-col items-center text-center gap-5">
            <div className="w-40 sm:w-48">
              <KryptonHeroShowcase priority />
            </div>
            <div className="space-y-1.5">
              <p className="font-display text-2xl font-bold tracking-wider text-white">
                KRYPTON <span className="text-[#00FF87]">FF</span>
              </p>
              <p className="text-xs tracking-[0.18em] text-[#94A3B8]">
                GAMING IDENTITY PLATFORM
              </p>
            </div>
            <div className="w-44 h-1 rounded-full bg-[#0E171D] overflow-hidden mt-1">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="h-full w-full bg-gradient-to-r from-[#00FF87] via-[#7CFFC4] to-[#00FF87]"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
