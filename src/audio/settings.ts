/** Sound settings, persisted in localStorage (inside try/catch: storage may be unavailable). */
import { create } from 'zustand';

const KEY = 'foretwin.audio';

export interface SoundSettings {
  /** Master on/off (the top-bar toggle). */
  on: boolean;
  /** Master volume, 0 to 1. */
  volume: number;
  /** Separate mute for alarm chimes, relay clicks and vibration. */
  alarmsOn: boolean;
}

const DEFAULTS: SoundSettings = { on: true, volume: 0.8, alarmsOn: true };

function read(): SoundSettings {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const v = JSON.parse(raw) as Partial<SoundSettings>;
    return {
      on: typeof v.on === 'boolean' ? v.on : DEFAULTS.on,
      volume: typeof v.volume === 'number' && v.volume >= 0 && v.volume <= 1 ? v.volume : DEFAULTS.volume,
      alarmsOn: typeof v.alarmsOn === 'boolean' ? v.alarmsOn : DEFAULTS.alarmsOn,
    };
  } catch {
    return DEFAULTS;
  }
}

function write(s: SoundSettings) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable: keep in memory only */
  }
}

interface SoundState extends SoundSettings {
  /** True once a user gesture has unlocked the AudioContext. */
  unlocked: boolean;
  setOn: (on: boolean) => void;
  setVolume: (v: number) => void;
  setAlarmsOn: (on: boolean) => void;
  markUnlocked: () => void;
}

const pick = (s: SoundState): SoundSettings => ({ on: s.on, volume: s.volume, alarmsOn: s.alarmsOn });

export const useSound = create<SoundState>((set, get) => ({
  ...(typeof window === 'undefined' ? DEFAULTS : read()),
  unlocked: false,
  setOn: (on) => { set({ on }); write(pick(get())); },
  setVolume: (volume) => { set({ volume: Math.min(1, Math.max(0, volume)) }); write(pick(get())); },
  setAlarmsOn: (alarmsOn) => { set({ alarmsOn }); write(pick(get())); },
  markUnlocked: () => set({ unlocked: true }),
}));
