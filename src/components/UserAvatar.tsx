import { User as UserIcon } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiUrl } from '../lib/api.ts';

interface UserAvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'circle' | 'rounded';
  className?: string;
  fallbackSrc?: string;
  showLoadingSpinner?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-24 w-24 sm:h-28 sm:w-28 text-xl',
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
}) => {
  const normalizedSrc = resolveAvatarSrc(src);
  const normalizedFallback = resolveAvatarSrc(fallbackSrc);

  const [activeSrc, setActiveSrc] = useState<string | null>(normalizedSrc);
  const [loading, setLoading] = useState<boolean>(Boolean(normalizedSrc));
  const [failed, setFailed] = useState<boolean>(false);

  useEffect(() => {
    setActiveSrc(normalizedSrc);
    setFailed(false);
    setLoading(Boolean(normalizedSrc));
  }, [normalizedSrc]);

  const displayName = (name || 'Player').trim();
  const initial = displayName.charAt(0).toUpperCase() || 'P';
  const radiusClass =
    shape === 'circle'
      ? 'rounded-full'
      : size === 'xl'
      ? 'rounded-2xl'
      : 'rounded-xl';

  const handleError = () => {
    if (normalizedFallback && activeSrc !== normalizedFallback) {
      setActiveSrc(normalizedFallback);
      setLoading(true);
      setFailed(false);
      return;
    }
    setFailed(true);
    setLoading(false);
  };

  return (
    <div
      className={`relative overflow-hidden shrink-0 border border-[#D4AF37]/45 bg-[#1F1F1F] flex items-center justify-center select-none ${SIZE_CLASSES[size]} ${radiusClass} ${className}`}
    >
      {activeSrc && !failed ? (
        <>
          {loading && showLoadingSpinner && (
            <div
              aria-hidden="true"
              className="absolute inset-0 z-10 flex items-center justify-center bg-[#1F1F1F]/80"
            >
              <div className="h-3.5 w-3.5 rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37] animate-spin" />
            </div>
          )}
          <img
            src={activeSrc}
            alt={displayName}
            referrerPolicy="no-referrer"
            onLoad={() => setLoading(false)}
            onError={handleError}
            className={`h-full w-full object-cover transition-opacity duration-200 ${
              loading ? 'opacity-0' : 'opacity-100'
            }`}
          />
        </>
      ) : (
        <div className="h-full w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#1F1F1F] to-[#1a2431] text-[#D4AF37]">
          {size === 'xl' ? (
            <>
              <UserIcon className={ICON_SIZES[size]} />
              <span className="text-[10px] font-mono-tabular mt-1 text-[#94A3B8]">
                {initial}
              </span>
            </>
          ) : (
            <span className="font-bold leading-none">{initial}</span>
          )}
        </div>
      )}
    </div>
  );
};
