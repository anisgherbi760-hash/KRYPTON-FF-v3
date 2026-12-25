import React, { useEffect } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { useI18n } from '../lib/i18n.ts';

interface FeatureUnavailableModalProps {
  open: boolean;
  title?: string;
  message?: string;
  featureLabel?: string;
  onClose: () => void;
}

export const FeatureUnavailableModal: React.FC<FeatureUnavailableModalProps> = ({
  open,
  title,
  message,
  featureLabel,
  onClose,
}) => {
  const { lang, dir } = useI18n();

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const fallbackTitle =
    lang === 'fr'
      ? 'Indisponible pour le moment'
      : lang === 'en'
      ? 'Currently Unavailable'
      : 'غير متوفر حالياً';
  const fallbackMessage =
    lang === 'fr'
      ? 'Ce service est actuellement indisponible. Veuillez réessayer plus tard.'
      : lang === 'en'
      ? 'This service is currently unavailable. Please try again later.'
      : 'هذه الخدمة غير متوفرة حالياً، يرجى المحاولة لاحقاً.';
  const closeLabel = lang === 'fr' ? 'Fermer' : lang === 'en' ? 'Close' : 'إغلاق';

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-in fade-in duration-200"
      dir={dir}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="feature-unavailable-title"
      aria-describedby="feature-unavailable-desc"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-red-500/40 bg-gradient-to-b from-[#1a0b0e] via-[#12080a] to-[#0b0709] p-6 sm:p-8 text-center shadow-[0_0_60px_rgba(239,68,68,0.28)] animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-red-600/25 blur-3xl"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label={closeLabel}
          className="absolute top-4 end-4 flex h-9 w-9 items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 text-red-200/80 transition hover:border-red-400/60 hover:bg-red-500/20 hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-red-500/40 bg-red-500/15 shadow-[0_0_32px_rgba(239,68,68,0.35)]">
          <div className="absolute inset-0 animate-ping rounded-2xl bg-red-500/15" />
          <ShieldAlert className="relative h-10 w-10 text-red-400" strokeWidth={2} />
        </div>

        {featureLabel && (
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300">
            <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
            <span>{featureLabel}</span>
          </div>
        )}

        <h3
          id="feature-unavailable-title"
          className="mb-3 text-xl sm:text-2xl font-black tracking-tight text-white"
        >
          {title || fallbackTitle}
        </h3>

        <p
          id="feature-unavailable-desc"
          className="mb-7 text-sm sm:text-base leading-relaxed text-red-100/80 whitespace-pre-line break-words"
        >
          {message || fallbackMessage}
        </p>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl border border-red-400/50 bg-gradient-to-l from-red-600 to-rose-600 px-6 py-3 text-sm font-black text-white shadow-lg shadow-red-900/40 transition hover:from-red-500 hover:to-rose-500 active:scale-[0.99] cursor-pointer"
        >
          {closeLabel}
        </button>
      </div>
    </div>
  );
};
