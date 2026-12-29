import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  short: string;
  dir: 'rtl' | 'ltr';
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'ar', label: 'العربية', short: 'AR', dir: 'rtl' },
  { code: 'en', label: 'English', short: 'EN', dir: 'ltr' },
  { code: 'fr', label: 'Français', short: 'FR', dir: 'ltr' },
];

export function CountryFlagSvg({ code, className = 'h-4 w-6 rounded-[3px] shrink-0 overflow-hidden shadow-sm' }: { code: SupportedLanguage; className?: string }) {
  if (code === 'ar') {
    // Algeria (DZ) crisp SVG flag
    return (
      <svg viewBox="0 0 36 24" aria-hidden="true" className={className}>
        <rect width="18" height="24" fill="#006233" />
        <rect x="18" width="18" height="24" fill="#FFFFFF" />
        <circle cx="18" cy="12" r="6" fill="#D21034" />
        <circle cx="19.6" cy="12" r="4.8" fill="#FFFFFF" />
        <polygon
          points="20.4,9.6 20.95,11.15 22.6,11.15 21.25,12.1 21.75,13.65 20.4,12.7 19.05,13.65 19.55,12.1 18.2,11.15 19.85,11.15"
          fill="#D21034"
        />
      </svg>
    );
  }
  if (code === 'en') {
    // United Kingdom (GB) crisp SVG flag
    return (
      <svg viewBox="0 0 36 24" aria-hidden="true" className={className}>
        <rect width="36" height="24" fill="#012169" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#FFFFFF" strokeWidth="4.5" />
        <path d="M0 0L36 24M36 0L0 24" stroke="#C8102E" strokeWidth="2.2" />
        <path d="M18 0V24M0 12H36" stroke="#FFFFFF" strokeWidth="7" />
        <path d="M18 0V24M0 12H36" stroke="#C8102E" strokeWidth="4" />
      </svg>
    );
  }
  // France (FR) crisp SVG flag
  return (
    <svg viewBox="0 0 36 24" aria-hidden="true" className={className}>
      <rect width="12" height="24" fill="#002395" />
      <rect x="12" width="12" height="24" fill="#FFFFFF" />
      <rect x="24" width="12" height="24" fill="#ED2939" />
    </svg>
  );
}

interface LanguageDropdownProps {
  lang: SupportedLanguage;
  onSelectLang: (lang: SupportedLanguage) => void;
  compact?: boolean;
  fullWidth?: boolean;
}

export function LanguageDropdown({
  lang,
  onSelectLang,
  compact = false,
  fullWidth = false,
}: LanguageDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const current = LANGUAGE_OPTIONS.find((o) => o.code === lang) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${fullWidth ? 'w-full' : 'inline-block'}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        className={`inline-flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#0E1326] px-2.5 py-1.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#00E5FF]/60 transition-colors cursor-pointer min-h-[38px] sm:min-h-[40px] ${
          fullWidth ? 'w-full' : ''
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <CountryFlagSvg code={current.code} className="h-3.5 w-5 rounded-[2px] shrink-0 overflow-hidden ring-1 ring-white/15" />
          <span className="whitespace-nowrap">
            {compact ? current.short : `${current.label} (${current.short})`}
          </span>
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-[#94A3B8] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Languages"
          className={`absolute top-full mt-2 z-50 min-w-[180px] rounded-xl border border-[#9333EA]/35 bg-[#0B1020] p-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.65)] backdrop-blur-xl ${
            lang === 'ar' ? 'start-0' : 'end-0'
          } ${fullWidth ? 'w-full' : ''}`}
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const selected = opt.code === lang;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectLang(opt.code);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-[40px] ${
                  selected
                    ? 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/35'
                    : 'text-[#E2E8F0] border border-transparent hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <CountryFlagSvg code={opt.code} className="h-4 w-6 rounded-[3px] shrink-0 overflow-hidden ring-1 ring-white/15" />
                  <span className="truncate">{opt.label}</span>
                  <span className="text-[10px] font-mono opacity-75">({opt.short})</span>
                </span>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#00E5FF]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
