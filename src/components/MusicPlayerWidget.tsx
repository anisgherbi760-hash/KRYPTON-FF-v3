import React, { useEffect, useState } from 'react';
import {
  Disc3,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Music,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
import {
  kryptonAudioEngine,
  MUSIC_TRACKS,
  loadMusicSettings,
  saveMusicSettings,
} from '../lib/audioEngine.ts';
import type { MusicSettings, MusicTrackId } from '../types/krypton';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface MusicPlayerWidgetProps {
  lang: SupportedLanguage;
}

export const MusicPlayerWidget: React.FC<MusicPlayerWidgetProps> = ({ lang }) => {
  const [settings, setSettings] = useState<MusicSettings>(() => loadMusicSettings());
  const [isExpanded, setIsExpanded] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    // Sync with audioEngine initial state
    setSettings(kryptonAudioEngine.getSettings());
    setIsPlaying(kryptonAudioEngine.getSettings().enabled);
  }, []);

  const handleTogglePlay = () => {
    const nextEnabled = !isPlaying;
    setIsPlaying(nextEnabled);
    const updated: MusicSettings = { ...settings, enabled: nextEnabled };
    setSettings(updated);
    saveMusicSettings(updated);
    kryptonAudioEngine.updateSettings(updated);
  };

  const handleTrackChange = (direction: 'next' | 'prev') => {
    const currentIndex = MUSIC_TRACKS.findIndex((t) => t.id === settings.trackId);
    let nextIdx = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (nextIdx >= MUSIC_TRACKS.length) nextIdx = 0;
    if (nextIdx < 0) nextIdx = MUSIC_TRACKS.length - 1;
    const nextTrackId = MUSIC_TRACKS[nextIdx].id;

    const updated: MusicSettings = { ...settings, trackId: nextTrackId, enabled: true };
    setSettings(updated);
    setIsPlaying(true);
    saveMusicSettings(updated);
    kryptonAudioEngine.updateSettings(updated);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    const updated: MusicSettings = { ...settings, volume: val };
    setSettings(updated);
    saveMusicSettings(updated);
    kryptonAudioEngine.updateSettings(updated);
  };

  const handleToggleMute = () => {
    const updated: MusicSettings = {
      ...settings,
      volume: settings.volume > 0 ? 0 : 0.35,
    };
    setSettings(updated);
    saveMusicSettings(updated);
    kryptonAudioEngine.updateSettings(updated);
  };

  const activeTrack =
    MUSIC_TRACKS.find((t) => t.id === settings.trackId) || MUSIC_TRACKS[0];
  const trackLabel = activeTrack.label[lang] || activeTrack.label.en;

  return (
    <div className="fixed bottom-5 left-5 z-40 select-none">
      <div className="rounded-2xl border border-[#D4AF37]/45 bg-[#171717]/95 shadow-2xl backdrop-blur-md overflow-hidden transition-all duration-300">
        {/* Main Bar / Collapsed View */}
        <div className="flex items-center gap-3 px-3.5 py-2.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className={`relative h-10 w-10 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
              isPlaying
                ? 'border-[#D4AF37] bg-[#D4AF37]/20 text-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.4)] animate-pulse'
                : 'border-white/10 bg-black/40 text-white/70 hover:text-white'
            }`}
            title={isPlaying ? 'Pause Music' : 'Play Music'}
          >
            <Disc3 className={`h-5 w-5 ${isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
            <div className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#171717] border border-[#D4AF37] flex items-center justify-center text-[9px] text-[#D4AF37] font-bold">
              {isPlaying ? '▶' : '❚❚'}
            </div>
          </button>

          <div
            className="flex flex-col min-w-[130px] max-w-[180px] cursor-pointer"
            onClick={() => setIsExpanded((prev) => !prev)}
          >
            <div className="text-[10px] font-mono tracking-wider text-[#D4AF37] uppercase flex items-center gap-1">
              <Music className="h-2.5 w-2.5" />
              <span>KRYPTON AUDIO</span>
            </div>
            <div className="text-xs font-bold text-white truncate">
              {trackLabel.split('—')[0]}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleTrackChange('prev')}
              className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
              title="Previous Track"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleTrackChange('next')}
              className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-white/70 hover:text-white transition-colors cursor-pointer"
              title="Next Track"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="h-7 w-7 rounded-lg hover:bg-white/10 flex items-center justify-center text-[#D4AF37] transition-colors cursor-pointer ml-0.5"
              title="Expand Controls"
            >
              {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Expanded Drawer */}
        {isExpanded && (
          <div className="border-t border-white/10 bg-black/60 p-3.5 space-y-3">
            <div className="space-y-1">
              <div className="text-[11px] text-[#94A3B8]">Select Gaming Track:</div>
              <div className="grid grid-cols-1 gap-1">
                {MUSIC_TRACKS.map((t) => {
                  const active = t.id === settings.trackId;
                  const label = t.label[lang] || t.label.en;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        const updated: MusicSettings = {
                          ...settings,
                          trackId: t.id,
                          enabled: true,
                        };
                        setSettings(updated);
                        setIsPlaying(true);
                        saveMusicSettings(updated);
                        kryptonAudioEngine.updateSettings(updated);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between transition-all cursor-pointer ${
                        active
                          ? 'bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#D4AF37] font-bold'
                          : 'bg-white/5 hover:bg-white/10 text-white/80'
                      }`}
                    >
                      <span className="truncate">{label}</span>
                      {active && isPlaying && <span className="text-[10px] animate-pulse">Playing</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleToggleMute}
                className="text-white/70 hover:text-[#D4AF37] transition-colors cursor-pointer"
              >
                {settings.volume === 0 ? (
                  <VolumeX className="h-4 w-4 text-red-400" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#D4AF37]" />
                )}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.volume}
                onChange={handleVolumeChange}
                className="w-full accent-[#D4AF37] cursor-pointer h-1.5 bg-white/10 rounded-lg"
              />
              <span className="text-[10px] font-mono text-[#94A3B8] w-8 text-right">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
