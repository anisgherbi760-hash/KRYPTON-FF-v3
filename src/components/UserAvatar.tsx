import { User as UserIcon } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiUrl } from '../lib/api.ts';
import { isImageUrlFailed, markImageUrlFailed } from '../lib/imageCache.ts';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  className?: string;
  fallbackSrc?: string;
  showLoadingSpinner?: boolean;
  priority?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 sm:h-28 sm:w-28 text-xl',
};

const SIZE_PIXELS: Record<NonNullable<UserAvatarProps['size']>, number> = {
  xs: 24,
  sm: 32,
  md: 40,
  lg: 56,
  xl: 112,
};

const ICON_SIZES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
  xl: 'h-11 w-11',
};

export function resolveAvatarSrc(src?: string | null): string | null {
  if (!src || typeof src !== 'string') return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) {
    return apiUrl(trimmed);
  }
  return trimmed;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  size = 'sm',
  shape = 'circle',
  className = '',
  fallbackSrc,
  showLoadingSpinner = true,
  priority = false,
}) => {
  const normalizedSrc = resolveAvatarSrc(src);
  const normalizedFallback = resolveAvatarSrc(fallbackSrc);
  const pxSize = SIZE_PIXELS[size];

  const [baseSrc, setBaseSrc] = useState<string | null>(() => {
    if (normalizedSrc && !isImageUrlFailed(normalizedSrc)) return normalizedSrc;
    if (normalizedFallback && !isImageUrlFailed(normalizedFallback)) return normalizedFallback;
    return null;
  });
  const [loading, setLoading] = useState<boolean>(Boolean(baseSrc));
  const [failed, setFailed] = useState<boolean>(!baseSrc && Boolean(normalizedSrc || normalizedFallback));
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const next =
      normalizedSrc && !isImageUrlFailed(normalizedSrc)
        ? normalizedSrc
        : normalizedFallback && !isImageUrlFailed(normalizedFallback)
        ? normalizedFallback
        : null;
    setBaseSrc(next);
    setFailed(!next);
    setLoading(Boolean(next));
  }, [normalizedSrc, normalizedFallback]);

  const effectiveSrc = baseSrc;

  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setLoading(false);
    }
  }, [effectiveSrc]);

  const displayName = (name || '').trim();
  const lowerName = displayName.toLowerCase();
  const isGeneric =
    !displayName ||
    lowerName === 'guest' ||
    lowerName === 'gamer' ||
    lowerName === 'player' ||
    lowerName === 'user';
  const initial = isGeneric ? '' : displayName.charAt(0).toUpperCase();
  const radiusClass =
    shape === 'circle'
      ? 'rounded-full'
      : size === 'xl'
      ? 'rounded-2xl'
      : 'rounded-xl';

  const handleError = () => {
    if (baseSrc) {
      markImageUrlFailed(baseSrc);
    }
    if (
      normalizedFallback &&
      baseSrc !== normalizedFallback &&
      !isImageUrlFailed(normalizedFallback)
    ) {
      setBaseSrc(normalizedFallback);
      setLoading(true);
      setFailed(false);
      return;
    }
    setFailed(true);
    setLoading(false);
  };

  return (
    <div
      className={`relative overflow-hidden shrink-0 border border-[#00E5FF]/35 bg-[#0E1326] flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${radiusClass} ${className}`}
    >
      {effectiveSrc && !failed ? (
        <>
          {loading && showLoadingSpinner && (
            <div
              aria-hidden="true"
              className="absolute inset-0 z-10 bg-white/5 animate-pulse"
            />
          )}
          <img
            ref={imgRef}
            src={effectiveSrc}
            alt={displayName || 'Player'}
            width={pxSize}
            height={pxSize}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            draggable={false}
            data-protect-media="true"
            referrerPolicy="no-referrer"
            onLoad={() => setLoading(false)}
            onError={handleError}
            className={`krypton-protect-media h-full w-full object-cover transition-opacity duration-200 ${
              loading ? 'opacity-0' : 'opacity-100'
            }`}
          />
        </>
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0E1326] via-[#131c38] to-[#080B16] text-[#00E5FF]">
          <UserIcon className={ICON_SIZES[size]} />
          {!isGeneric && initial && size === 'xl' && (
            <span className="text-[11px] font-mono-tabular mt-1 text-[#94A3B8]">
              {initial}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
