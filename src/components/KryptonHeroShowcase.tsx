import { useState } from 'react';
import { BrandLogo } from './BrandLogo.tsx';

export const KRYPTON_HERO_IMAGE_SRC = '/assets/aistudio/1797592627903_d8ac7841.jpg';

interface KryptonHeroShowcaseProps {
  className?: string;
  priority?: boolean;
}

export function KryptonHeroShowcase({
  className = '',
  priority = true,
}: KryptonHeroShowcaseProps) {
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`krypton-hero-enter relative w-full aspect-square select-none ${className}`}
    >
      {/* Ambient Neon Green Deep-Space Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-3 rounded-3xl bg-[radial-gradient(circle_at_50%_45%,rgba(0,255,135,0.22),rgba(0,255,135,0.05)_52%,transparent_75%)] blur-xl"
      />

      {/* Angled Cyber Frame Shadow Container */}
      <div className="krypton-cyber-frame-shadow relative h-full w-full">
        {/* Clipped Geometric Angled Artwork Surface */}
        <div className="krypton-cyber-clip relative h-full w-full overflow-hidden bg-[#04080C]">
          {!imgError ? (
            <img
              src={KRYPTON_HERO_IMAGE_SRC}
              alt="KRYPTON FF — Futuristic Space Hero Emblem"
              fetchPriority={priority ? 'high' : 'auto'}
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={() => setImgLoaded(true)}
              onError={() => setImgError(true)}
              className={`h-full w-full object-cover object-center transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.02] ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_50%_40%,rgba(0,255,135,0.22),#04080C_72%)] p-6">
              <BrandLogo size="xl" showWordmark={false} />
              <div className="text-center">
                <div className="font-display text-2xl font-black tracking-wider text-white">
                  KRYPTON <span className="text-[#00FF87]">FF</span>
                </div>
              </div>
            </div>
          )}

          {/* Balanced Inner Glassmorphism Sheen & Cinematic Green Rim Lighting */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(0,255,135,0.12)_0%,transparent_28%,transparent_74%,rgba(0,255,135,0.14)_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/10"
          />
        </div>

        {/* Precision Angled SVG Borders & Glowing Neon Green Selective Edge Accents */}
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        >
          {/* Base hairline cyber bevel frame */}
          <polygon
            points="10,0 95,0 100,5 100,90 90,100 5,100 0,95 0,10"
            fill="none"
            stroke="rgba(0, 255, 135, 0.28)"
            strokeWidth="1.25"
            vectorEffect="non-scaling-stroke"
          />

          {/* Glowing Neon Green primary angled cut — Top-Left */}
          <polyline
            points="0,24 0,10 10,0 32,0"
            fill="none"
            stroke="#00FF87"
            strokeWidth="2.6"
            strokeLinecap="square"
            vectorEffect="non-scaling-stroke"
            style={{ filter: 'drop-shadow(0 0 6px rgba(0, 255, 135, 0.9))' }}
          />

          {/* Glowing Neon Green primary angled cut — Bottom-Right */}
          <polyline
            points="100,76 100,90 90,100 68,100"
            fill="none"
            stroke="#00FF87"
            strokeWidth="2.6"
            strokeLinecap="square"
            vectorEffect="non-scaling-stroke"
            style={{ filter: 'drop-shadow(0 0 6px rgba(0, 255, 135, 0.9))' }}
          />

          {/* Subtle Cyber Edge Ticks — Top-Right & Bottom-Left */}
          <polyline
            points="86,0 95,0 100,5 100,14"
            fill="none"
            stroke="rgba(0, 255, 135, 0.7)"
            strokeWidth="1.8"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points="0,86 0,95 5,100 14,100"
            fill="none"
            stroke="rgba(0, 255, 135, 0.7)"
            strokeWidth="1.8"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
    </div>
  );
}
