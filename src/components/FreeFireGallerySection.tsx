import { X } from 'lucide-react';
import { useState } from 'react';

interface GalleryItem {
  id: string;
  title: string;
  category: 'banners' | 'characters';
  src: string;
  subtitle: string;
}

const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'ff-hero-banner',
    title: 'Garena Free Fire Tactical Key Art',
    category: 'banners',
    src: '/assets/freefire/ff_hero_bg.jpg',
    subtitle: 'Official Battle Royale Arena Panorama',
  },
  {
    id: 'ff-event-1',
    title: 'Free Fire World Series & Championship',
    category: 'banners',
    src: '/assets/freefire/ff_event_1.jpg',
    subtitle: 'Official Seasonal Drop-Zone Key Visual',
  },
  {
    id: 'ff-esports',
    title: 'Free Fire Esports Main Stage',
    category: 'banners',
    src: '/assets/freefire/ff_esports_bg.jpg',
    subtitle: 'Official Global Tournament Backdrop',
  },
  {
    id: 'ff-event-3',
    title: 'Booyah Day Battlegrounds',
    category: 'banners',
    src: '/assets/freefire/ff_event_3.jpg',
    subtitle: 'Official Promotional Artwork',
  },
  {
    id: 'ff-event-4',
    title: 'Squad Tactical Assault',
    category: 'banners',
    src: '/assets/freefire/ff_event_4.jpg',
    subtitle: 'Official Free Fire Wallpaper',
  },
  {
    id: 'ff-promo-2025',
    title: 'Free Fire Reloaded Showcase',
    category: 'banners',
    src: '/assets/freefire/ff_promo_2025.jpg',
    subtitle: 'Official Campaign Artwork',
  },
  {
    id: 'ff-char-1',
    title: 'Free Fire Operative I',
    category: 'characters',
    src: '/assets/freefire/ff_char_1.png',
    subtitle: 'Official Character Render',
  },
  {
    id: 'ff-char-2',
    title: 'Free Fire Operative II',
    category: 'characters',
    src: '/assets/freefire/ff_char_2.png',
    subtitle: 'Official Character Render',
  },
  {
    id: 'ff-char-3',
    title: 'Free Fire Operative III',
    category: 'characters',
    src: '/assets/freefire/ff_char_3.png',
    subtitle: 'Official Character Render',
  },
  {
    id: 'ff-char-4',
    title: 'Free Fire Operative IV',
    category: 'characters',
    src: '/assets/freefire/ff_char_4.png',
    subtitle: 'Official Character Render',
  },
];

export function FreeFireGallerySection() {
  const [filter, setFilter] = useState<'all' | 'banners' | 'characters'>('all');
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  const visibleItems = GALLERY_ITEMS.filter((item) => {
    if (filter === 'all') return true;
    return item.category === filter;
  });

  return (
    <section id="gallery" className="relative z-10 py-14 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#18B982]">
              04. OFFICIAL FREE FIRE GALLERY
            </p>
            <h2 className="mt-1 font-display text-2xl sm:text-4xl font-bold text-[#F8FAFC] text-balance">
              Free Fire Characters & Promotional Banners
            </h2>
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl bg-[#111820] p-1 border border-white/10 self-start">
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
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#18B982] text-[#06090D]'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxItem(item)}
              className="group relative rounded-2xl overflow-hidden border border-white/10 bg-[#111820] text-left cursor-pointer hover:border-[#18B982]/60 transition-colors"
            >
              <div
                className={`relative w-full overflow-hidden bg-[#06090D] ${
                  item.category === 'characters'
                    ? 'aspect-[4/3] flex items-center justify-center p-4'
                    : 'aspect-video'
                }`}
              >
                {item.category === 'characters' && (
                  <img
                    src="/assets/freefire/ff_chars_bg.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-cover opacity-35"
                  />
                )}
                <img
                  src={item.src}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className={
                    item.category === 'characters'
                      ? 'relative z-10 h-full w-auto object-contain transition-transform duration-200 group-hover:scale-105'
                      : 'h-full w-full object-cover transition-transform duration-200 group-hover:scale-105'
                  }
                />
                <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#06090D] via-transparent to-transparent" />
              </div>
              <div className="p-4">
                <div className="text-[11px] text-[#22D3EE]">
                  {item.subtitle}
                </div>
                <div className="mt-1 font-display text-sm font-bold text-[#F8FAFC]">
                  {item.title}
                </div>
              </div>
            </button>
          ))}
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
            className="relative max-w-4xl w-full rounded-2xl border border-white/15 bg-[#090D12] overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3 border-b border-white/10">
              <div>
                <div className="font-display text-sm font-bold text-[#F8FAFC]">
                  {lightboxItem.title}
                </div>
                <div className="text-xs text-[#94A3B8]">
                  {lightboxItem.subtitle}
                </div>
              </div>
              <button
                type="button"
                aria-label="Close image preview"
                onClick={() => setLightboxItem(null)}
                className="rounded-lg p-2 text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-[#06090D] flex items-center justify-center p-4 max-h-[75vh]">
              <img
                src={lightboxItem.src}
                alt={lightboxItem.title}
                referrerPolicy="no-referrer"
                className="max-h-[68vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
