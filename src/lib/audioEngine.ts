import type { MusicSettings, MusicTrackId } from '../types/krypton';

const STORAGE_KEY = 'krypton_music_settings_v1';

export const MUSIC_TRACKS: Array<{
  id: MusicTrackId;
  label: { ar: string; en: string; fr: string };
  bpm: number;
  notesHz: number[];
  padHz: number[];
}> = [
  {
    id: 'cyber_pulse',
    label: {
      ar: 'Cyber Pulse — إلكتروني هادئ',
      en: 'Cyber Pulse — Ambient Synth',
      fr: 'Cyber Pulse — Synthé Ambiant',
    },
    bpm: 92,
    notesHz: [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 196],
    padHz: [110, 164.81, 220],
  },
  {
    id: 'tactical_night',
    label: {
      ar: 'Tactical Night — وضع العمليات',
      en: 'Tactical Night — Operations Focus',
      fr: 'Tactical Night — Mode Opérations',
    },
    bpm: 80,
    notesHz: [196, 233.08, 293.66, 349.23, 293.66, 233.08, 196, 146.83],
    padHz: [98, 146.83, 196],
  },
  {
    id: 'obsidian_chill',
    label: {
      ar: 'Obsidian Chill — هدوء الأوبسيديان',
      en: 'Obsidian Chill — Deep Chill',
      fr: 'Obsidian Chill — Ambiance Calme',
    },
    bpm: 72,
    notesHz: [174.61, 220, 261.63, 329.63, 261.63, 220, 174.61, 130.81],
    padHz: [87.31, 130.81, 174.61],
  },
];

export const DEFAULT_MUSIC_SETTINGS: MusicSettings = {
  enabled: false,
  trackId: 'cyber_pulse',
  volume: 0.35,
};

export function loadMusicSettings(defaults?: {
  trackId?: MusicTrackId;
  volume?: number;
}): MusicSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MusicSettings>;
      const validTrack = MUSIC_TRACKS.some((t) => t.id === parsed.trackId)
        ? (parsed.trackId as MusicTrackId)
        : defaults?.trackId || DEFAULT_MUSIC_SETTINGS.trackId;
      const vol =
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.min(1, Math.max(0, parsed.volume))
          : defaults?.volume ?? DEFAULT_MUSIC_SETTINGS.volume;
      return {
        enabled: Boolean(parsed.enabled),
        trackId: validTrack,
        volume: vol,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    enabled: false,
    trackId: defaults?.trackId || DEFAULT_MUSIC_SETTINGS.trackId,
    volume:
      typeof defaults?.volume === 'number'
        ? Math.min(1, Math.max(0, defaults.volume))
        : DEFAULT_MUSIC_SETTINGS.volume,
  };
}

export function saveMusicSettings(settings: MusicSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

class KryptonAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private loopTimer: number | null = null;
  private stepIndex = 0;
  private currentSettings: MusicSettings = { ...DEFAULT_MUSIC_SETTINGS };
  private isRunning = false;

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return true;
  }

  private getTrack() {
    return (
      MUSIC_TRACKS.find((t) => t.id === this.currentSettings.trackId) ||
      MUSIC_TRACKS[0]
    );
  }

  private stopSoundNodes(): void {
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    for (const osc of this.padOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // ignore
      }
    }
    this.padOscs = [];
    this.isRunning = false;
  }

  private startSoundNodes(): void {
    this.stopSoundNodes();
    if (!this.ensureContext() || !this.ctx || !this.masterGain) return;

    const track = this.getTrack();
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const targetGain = Math.min(0.32, Math.max(0.01, this.currentSettings.volume * 0.28));
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(targetGain, now, 0.35);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    const padGain = ctx.createGain();
    padGain.gain.value = 0.28;
    padFilter.connect(padGain);
    padGain.connect(this.masterGain);

    for (const hz of track.padHz) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = hz;
      osc.connect(padFilter);
      osc.start();
      this.padOscs.push(osc);
    }

    const stepMs = Math.round((60 / track.bpm / 2) * 1000);
    this.stepIndex = 0;
    this.loopTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || !this.isRunning) return;
      const t = this.ctx.currentTime;
      const freq = track.notesHz[this.stepIndex % track.notesHz.length];
      this.stepIndex += 1;

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, t);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.24, t + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.56);
    }, stepMs);

    this.isRunning = true;
  }

  apply(settings: MusicSettings, featureAllowed: boolean): void {
    const trackChanged = settings.trackId !== this.currentSettings.trackId;
    this.currentSettings = { ...settings };

    if (!featureAllowed || !settings.enabled) {
      if (this.ctx && this.masterGain && this.isRunning) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.15);
      }
      this.stopSoundNodes();
      return;
    }

    if (!this.isRunning || trackChanged) {
      this.startSoundNodes();
      return;
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const targetGain = Math.min(0.32, Math.max(0.01, settings.volume * 0.28));
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(targetGain, now, 0.12);
    }
  }

  getSettings(): MusicSettings {
    return { ...this.currentSettings };
  }

  updateSettings(settings: MusicSettings): void {
    this.apply(settings, true);
  }

  stop(): void {
    this.stopSoundNodes();
  }
}

export const kryptonAudioEngine = new KryptonAudioEngine();
