import { ImageOff, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { GalleryMediaItem } from '../types/krypton.ts';

interface GalleryItem {
  id: string;
  title: string;
  category: 'banners' | 'characters';
  src: string;
  subtitle: string;
  alt: string;
}

const GALLERY_FALLBACK_SRC = '/assets/freefire/ff_hero_bg.webp';

const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'ff-hero-banner',
    title: 'Garena Free Fire Tactical Key Art',
    category: 'banners',
    src: '/assets/freefire/ff_hero_bg.webp',
    subtitle: 'Official Battle Royale Arena Panorama',
    alt: 'Garena Free Fire tactical battle royale arena key art banner',
  },
  {
    id: 'ff-event-1',
    title: 'Free Fire World Series & Championship',
    category: 'banners',
    src: '/assets/freefire/ff_event_1.webp',
    subtitle: 'Official Seasonal Drop-Zone Key Visual',
    alt: 'Free Fire World Series championship seasonal drop-zone visual',
  },
  {
    id: 'ff-esports',
    title: 'Free Fire Esports Main Stage',
    category: 'banners',
    src: '/assets/freefire/ff_esports_bg.webp',
    subtitle: 'Official Global Tournament Backdrop',
    alt: 'Free Fire global esports tournament main stage arena backdrop',
  },
  {
    id: 'ff-event-3',
    title: 'Booyah Day Battlegrounds',
    category: 'banners',
    src: '/assets/freefire/ff_event_3.webp',
    subtitle: 'Official Promotional Artwork',
    alt: 'Free Fire Booyah Day battlegrounds promotional banner artwork',
  },
  {
    id: 'ff-event-4',
    title: 'Squad Tactical Assault',
    category: 'banners',
    src: '/assets/freefire/ff_event_4.webp',
    subtitle: 'Official Free Fire Wallpaper',
    alt: 'Free Fire tactical squad assault official high-resolution wallpaper',
  },
  {
    id: 'ff-promo-2025',
    title: 'Free Fire Reloaded Showcase',
    category: 'banners',
    src: '/assets/freefire/ff_promo_2025.webp',
    subtitle: 'Official Campaign Artwork',
    alt: 'Free Fire Reloaded official seasonal campaign showcase banner',
  },
  {
    id: 'ff-char-1',
    title: 'Free Fire Operative I',
    category: 'characters',
    src: '/assets/freefire/ff_char_1.webp',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative I tactical character render',
  },
  {
    id: 'ff-char-2',
    title: 'Free Fire Operative II',
    category: 'characters',
    src: '/assets/freefire/ff_char_2.webp',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative II character portrait render',
  },
  {
    id: 'ff-char-3',
    title: 'Free Fire Operative III',
    category: 'characters',
    src: '/assets/freefire/ff_char_3.webp',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative III character portrait render',
  },
  {
    id: 'ff-char-4',
    title: 'Free Fire Operative IV',
    category: 'characters',
    src: '/assets/freefire/ff_char_4.webp',
    subtitle: 'Official Character Render',
    alt: 'Official Free Fire Operative IV character portrait render',
  },
];

export function FreeFireGallerySection({
  items,
}: {
  items?: GalleryMediaItem[];
} = {}) {
  const [filter, setFilter] = useState<'all' | 'banners' | 'characters'>('all');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);
  const [loadedMap, setLoadedMap] = useState<Record<string, boolean>>({});
  const [fallbackMap, setFallbackMap] = useState<Record<string, boolean>>({});
  const [unavailableMap, setUnavailableMap] = useState<Record<string, boolean>>({});
  const [lightboxLoaded, setLightboxLoaded] = useState(false);
  const [lightboxFallback, setLightboxFallback] = useState(false);
  const [lightboxUnavailable, setLightboxUnavailable] = useState(false);

  useEffect(() => {
    if (!lightboxItem) return;
    setLightboxLoaded(false);
    setLightboxFallback(Boolean(fallbackMap[lightboxItem.id]));
    setLightboxUnavailable(Boolean(unavailableMap[lightboxItem.id]));

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxItem, fallbackMap, unavailableMap]);

  const sourceItems: GalleryItem[] =
    items && items.length > 0
      ? items.filter((it) => it.active !== false)
      : GALLERY_ITEMS;

  const visibleItems = sourceItems.filter((item) => {
    if (filter === 'all') return true;
    return item.category === filter;
  });

  const handleCardImageError = (item: GalleryItem) => {
    if (!fallbackMap[item.id] && item.src !== GALLERY_FALLBACK_SRC) {
      setFallbackMap((prev) => ({ ...prev, [item.id]: true }));
      return;
    }
    setUnavailableMap((prev) => ({ ...prev, [item.id]: true }));
    setLoadedMap((prev) => ({ ...prev, [item.id]: true }));
  };

  return (
    <section id="gallery" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#D4AF37]">
              04. OFFICIAL FREE FIRE GALLERY
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Free Fire Characters & Promotional Banners
            </h2>
          </div>

          <div className="flex flex-wrap sm:inline-flex items-center gap-1 rounded-xl bg-[#1F1F1F] p-1 border border-white/10 w-full sm:w-auto self-start">
            {(
              [
                { id: 'all', label: 'All Media' },
                { id: 'banners', label: 'Banners & Events' },
                { id: 'characters', label: 'Characters' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`flex-1 sm:flex-none justify-center rounded-lg px-3 sm:px-3.5 py-2 min-h-[40px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#D4AF37] text-[#171717]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleItems.map((item) => {
            const isLoaded = Boolean(loadedMap[item.id]);
            const isUnavailable = Boolean(unavailableMap[item.id]);
            const activeSrc = fallbackMap[item.id] ? GALLERY_FALLBACK_SRC : item.src;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#1F1F1F] text-left cursor-pointer hover:border-[#D4AF37]/60 transition-colors"
              >
                <div
                  className={`relative w-full overflow-hidden bg-[#171717] ${
                    item.category === 'characters'
                      ? 'aspect-[4/3] flex items-center justify-center p-4'
                      : 'aspect-video'
                  }`}
                >
                  {item.category === 'characters' && (
                    <img
                      src="/assets/freefire/ff_chars_bg.webp"
                      alt=""
                      width={1440}
                      height={900}
                      loading="lazy"
                      decoding="async"
                      aria-hidden="true"
                      className="absolute inset-0 h-full w-full object-cover opacity-35"
                    />
                  )}
                  {!isLoaded && !isUnavailable && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 z-20 flex items-center justify-center bg-[#171717]/70"
                    >
                      <Loader2 className="h-5 w-5 animate-spin text-[#D4AF37]" />
                    </div>
                  )}
                  {isUnavailable ? (
                    <div className="relative z-10 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-[#94A3B8]">
                      <ImageOff className="h-5 w-5 text-amber-300" />
                      <span>Image unavailable</span>
                    </div>
                  ) : (
                    <img
                      src={activeSrc}
                      alt={item.alt}
                      width={item.category === 'characters' ? 220 : 1280}
                      height={item.category === 'characters' ? 394 : 720}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onLoad={() =>
                        setLoadedMap((prev) => ({ ...prev, [item.id]: true }))
                      }
                      onError={() => handleCardImageError(item)}
                      className={
                        item.category === 'characters'
                          ? 'relative z-10 h-full w-auto object-contain transition-transform duration-200 group-hover:scale-105'
                          : 'h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                      }
                    />
                  )}
                  <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-[#171717] via-transparent to-transparent" />
                </div>
                <div className="p-4">
                  <div className="text-[11px] text-[#F5F1E6]">
                    {item.subtitle}
                  </div>
                  <div className="mt-1 font-display text-sm font-bold text-[#F8FAFC]">
                    {item.title}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full max-h-[92dvh] flex flex-col rounded-2xl border border-white/10 bg-[#171717] overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-white/10">
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-[#F8FAFC] truncate">
                  {lightboxItem.title}
                </div>
                <div className="text-xs text-[#94A3B8] truncate">
                  {lightboxItem.subtitle}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setLightboxItem(null)}
                className="rounded-lg p-2 min-h-[40px] min-w-[40px] flex items-center justify-center shrink-0 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative bg-[#171717] flex items-center justify-center p-3 sm:p-4 min-h-[220px] max-h-[75dvh] overflow-hidden">
              {!lightboxLoaded && !lightboxUnavailable && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <Loader2 className="h-6 w-6 animate-spin text-[#D4AF37]" />
                </div>
              )}
              {lightboxUnavailable ? (
                <div className="flex flex-col items-center gap-2 py-8 text-xs text-[#94A3B8]">
                  <ImageOff className="h-6 w-6 text-amber-300" />
                  <span>Failed to load gallery media asset.</span>
                </div>
              ) : (
                <img
                  src={
                    lightboxFallback ? GALLERY_FALLBACK_SRC : lightboxItem.src
                  }
                  alt={lightboxItem.alt}
                  referrerPolicy="no-referrer"
                  onLoad={() => setLightboxLoaded(true)}
                  onError={() => {
                    if (
                      !lightboxFallback &&
                      lightboxItem.src !== GALLERY_FALLBACK_SRC
                    ) {
                      setLightboxFallback(true);
                    } else {
                      setLightboxUnavailable(true);
                      setLightboxLoaded(true);
                    }
                  }}
                  className="max-h-[68dvh] w-auto object-contain rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
