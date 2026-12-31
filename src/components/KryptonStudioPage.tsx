import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Moon,
  Palette,
  Sun,
  Type,
  Wand2,
} from 'lucide-react';
import { useState } from 'react';
import studioBannerImg from '../assets/images/krypton_studio_banner_1798273330754.webp';
import { useI18n } from '../lib/i18n.ts';
import { useExternalBios } from '../lib/useExternalBios.ts';
import { BioLibraryTool } from './studio/BioLibraryTool.tsx';
import { ColorBioGeneratorTool } from './studio/ColorBioGeneratorTool.tsx';
import { ManualDecorationsTool } from './studio/ManualDecorationsTool.tsx';
import { NameGeneratorTool } from './studio/NameGeneratorTool.tsx';

export type StudioToolTab = 'names' | 'manual' | 'color-bio' | 'bio-library';

interface KryptonStudioPageProps {
  onBackToHome: () => void;
}

const STUDIO_THEME_KEY = 'krypton_studio_theme_v1';

function getInitialStudioTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STUDIO_THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function KryptonStudioPage({ onBackToHome }: KryptonStudioPageProps) {
  const { lang, dir } = useI18n();
  const isAr = lang === 'ar';
  const isFr = lang === 'fr';
  const BackArrow = isAr ? ArrowRight : ArrowLeft;

  const [activeTab, setActiveTab] = useState<StudioToolTab>('names');
  const [studioTheme, setStudioTheme] = useState<'dark' | 'light'>(getInitialStudioTheme);
  const [incomingBioCode, setIncomingBioCode] = useState<{
    id: number;
    code: string;
  } | null>(null);
  const [incomingManualName, setIncomingManualName] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const externalBios = useExternalBios();

  const isDark = studioTheme === 'dark';

  const toggleStudioTheme = () => {
    setStudioTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(STUDIO_THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleSendToColorEditor = (code: string) => {
    setIncomingBioCode({ id: Date.now(), code });
    setActiveTab('color-bio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendToManualEditor = (text: string) => {
    setIncomingManualName({ id: Date.now(), text });
    setActiveTab('manual');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const tabs: {
    id: StudioToolTab;
    label: string;
    subtitle: string;
    icon: typeof Type;
  }[] = [
    {
      id: 'names',
      label: isAr
        ? 'مولّد الأسماء المزخرفة'
        : isFr
        ? 'Générateur de Pseudos'
        : 'Name Generator',
      subtitle: isAr
        ? 'زخارف Unicode عربية وإنجليزية'
        : isFr
        ? 'Styles Unicode AR & EN'
        : 'Arabic & English Unicode styles',
      icon: Type,
    },
    {
      id: 'manual',
      label: isAr
        ? 'الزخارف اليدوية'
        : isFr
        ? 'Décorations Manuelles'
        : 'Manual Decorations',
      subtitle: isAr
        ? 'مكتبة رموز وتركيب حر للنص'
        : isFr
        ? 'Symboles & composition libre'
        : 'Symbol library & free composer',
      icon: Wand2,
    },
    {
      id: 'color-bio',
      label: isAr
        ? 'بايو Free Fire الملوّن'
        : isFr
        ? 'Bio Free Fire Colorée'
        : 'Colorful Bio Generator',
      subtitle: isAr
        ? 'محرر أكواد HEX ومعاينة فورية'
        : isFr
        ? 'Éditeur HEX et aperçu en direct'
        : 'HEX editor & live validator',
      icon: Palette,
    },
    {
      id: 'bio-library',
      label: isAr
        ? 'مكتبة البايوهات الجاهزة'
        : isFr
        ? 'Bibliothèque de Bios'
        : 'Bio Library',
      subtitle: isAr
        ? 'بايوهات محترفين وكلانات'
        : isFr
        ? 'Pro, clans & bios courtes'
        : 'Pro, clan & short templates',
      icon: BookOpen,
    },
  ];

  return (
    <div
      dir={dir}
      className={`w-full flex-1 transition-colors duration-200 ${
        isDark
          ? 'bg-[#080B16] text-[#F8FAFC]'
          : 'bg-[#F4F6FA] text-slate-900'
      }`}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Studio Header */}
        <header
          className={`relative overflow-hidden rounded-2xl border p-5 sm:p-8 flex flex-col gap-6 ${
            isDark
              ? 'border-[#00E5FF]/30 bg-[#0B1021] shadow-[0_18px_48px_-22px_rgba(0,229,255,0.28)]'
              : 'border-slate-200 bg-white shadow-sm'
          }`}
        >
          <img
            src={studioBannerImg}
            alt=""
            aria-hidden="true"
            width={1376}
            height={768}
            decoding="async"
            fetchPriority="high"
            className={`pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-center ${
              isDark ? 'opacity-55' : 'opacity-18'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isDark
                ? 'bg-gradient-to-l from-[#080B16]/45 via-[#080B16]/82 to-[#080B16]/96'
                : 'bg-gradient-to-l from-white/55 via-white/88 to-white/97'
            }`}
          />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToHome}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer hover:underline underline-offset-4 min-h-[36px] ${
                isDark ? 'text-[#94A3B8] hover:text-[#F8FAFC]' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BackArrow className="h-4 w-4 shrink-0" />
              <span>
                {isAr ? 'العودة للرئيسية' : isFr ? 'Retour à l’accueil' : 'Back to Home'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleStudioTheme}
              aria-label={isDark ? 'Switch Studio to Light Mode' : 'Switch Studio to Dark Mode'}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 min-h-[40px] text-xs font-bold cursor-pointer transition-colors ${
                isDark
                  ? 'border-white/10 bg-[#080B16] text-[#F8FAFC] hover:border-[#00E5FF]'
                  : 'border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200'
              }`}
            >
              {isDark ? (
                <>
                  <Sun className="h-4 w-4 text-amber-300 shrink-0" />
                  <span>{isAr ? 'الوضع الفاتح' : isFr ? 'Mode clair' : 'Light Mode'}</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-slate-700 shrink-0" />
                  <span>{isAr ? 'الوضع الداكن' : isFr ? 'Mode sombre' : 'Dark Mode'}</span>
                </>
              )}
            </button>
          </div>

          <div className="relative z-10 space-y-2 max-w-3xl">
            <p
              className={`text-xs font-semibold tracking-wider uppercase ${
                isDark ? 'text-[#00E5FF]' : 'text-sky-700'
              }`}
            >
              KRYPTON STUDIO · {isAr ? 'مجاني بدون تسجيل دخول' : isFr ? 'Gratuit sans connexion' : 'Free · No Sign-In Required'}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
              {isAr
                ? 'استوديو الأسماء والبايو الاحترافي'
                : isFr
                ? 'Studio Pseudos & Bios Pro'
                : 'Name & Bio Generator Studio'}
            </h1>
            <p
              className={`text-xs sm:text-sm leading-relaxed ${
                isDark ? 'text-[#CBD5E1]' : 'text-slate-600'
              }`}
            >
              {isAr
                ? 'مولّد أسماء Free Fire مزخرفة بالعربية والإنجليزية، محرر أكواد بايو ملوّنة بمعاينة فورية، ومكتبة بايوهات جاهزة ومناسبة لـ Free Fire بدون الحاجة لتسجيل دخول.'
                : isFr
                ? 'Générateur de pseudos Unicode arabes et anglais, éditeur de bios colorées Free Fire avec aperçu en direct et bibliothèque de bios prêtes à copier sans connexion.'
                : 'Arabic & English Unicode nickname generator, colorful Free Fire bio editor with live preview, and a ready-to-copy bio library—no sign-in required.'}
            </p>
          </div>

          {/* 4 Independent Tool Switcher Tabs */}
          <nav
            aria-label={isAr ? 'أدوات الاستوديو' : 'Studio Tools'}
            className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-xl border p-4 text-start transition-all cursor-pointer flex items-start gap-3 min-h-[72px] ${
                    active
                      ? isDark
                        ? 'border-[#00E5FF] bg-[#00E5FF]/12 text-[#F8FAFC]'
                        : 'border-sky-600 bg-sky-50 text-slate-900'
                      : isDark
                      ? 'border-white/10 bg-[#080B16]/80 text-[#CBD5E1] hover:border-white/25'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`rounded-lg p-2 shrink-0 ${
                      active
                        ? isDark
                          ? 'bg-[#00E5FF] text-[#080B16]'
                          : 'bg-sky-600 text-white'
                        : isDark
                        ? 'bg-[#131A35] text-[#00E5FF]'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{tab.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 truncate ${
                        isDark ? 'text-[#94A3B8]' : 'text-slate-600'
                      }`}
                    >
                      {tab.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Active Tool Viewport */}
        {activeTab === 'names' && (
          <NameGeneratorTool
            lang={lang}
            theme={studioTheme}
            onSendToManualEditor={handleSendToManualEditor}
          />
        )}
        {activeTab === 'manual' && (
          <ManualDecorationsTool
            lang={lang}
            theme={studioTheme}
            incomingText={incomingManualName}
          />
        )}
        {activeTab === 'color-bio' && (
          <ColorBioGeneratorTool
            lang={lang}
            theme={studioTheme}
            incomingCode={incomingBioCode}
            externalBios={externalBios}
          />
        )}
        {activeTab === 'bio-library' && (
          <BioLibraryTool
            lang={lang}
            theme={studioTheme}
            onSendToColorEditor={handleSendToColorEditor}
            externalBios={externalBios}
          />
        )}
      </div>
    </div>
  );
}
