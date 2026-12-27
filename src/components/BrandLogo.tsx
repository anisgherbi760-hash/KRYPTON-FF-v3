import { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-14 w-14',
  xl: 'h-20 w-20',
};

const PIXEL_SIZE_MAP = {
  sm: 32,
  md: 40,
  lg: 56,
  xl: 80,
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  className = '',
}: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);
  const pxSize = PIXEL_SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center ${size === 'sm' ? 'gap-1.5 sm:gap-2.5' : 'gap-3'} shrink-0 ${className}`}>
      <span
        className={`relative inline-flex items-center justify-center rounded-lg bg-[#0E1326] border border-[#00E5FF]/40 shadow-[0_0_16px_-4px_rgba(0,229,255,0.45)] overflow-hidden shrink-0 ${SIZE_MAP[size]}`}
      >
        {!imgError ? (
          <img
            src="/assets/aistudio/logo-brand.webp"
            alt="KRYPTON FF Official Logo"
            width={pxSize}
            height={pxSize}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="font-display font-extrabold krypton-gradient-cyan-purple text-lg">
            K
          </span>
        )}
      </span>
      {showWordmark && (
        <span
          className={`font-display font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0 ${
            size === 'sm' ? 'text-xs min-[360px]:text-sm sm:text-lg' : 'text-lg'
          }`}
        >
          KRYPTON <span className="krypton-neon-cyan-glow">FF</span>
        </span>
      )}
    </span>
  );
}
