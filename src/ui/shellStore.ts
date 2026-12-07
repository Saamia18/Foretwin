import { create } from 'zustand';

const SOUND_KEY = 'foretwin.sound';

function readSound(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) === 'on';
  } catch {
    return false;
  }
}

interface ShellState {
  /** Sound starts off; browsers block audio until a user gesture anyway. */
  soundOn: boolean;
  demoMode: boolean;
  toggleSound: () => void;
  toggleDemo: () => void;
}

export const useShell = create<ShellState>((set, get) => ({
  soundOn: typeof window === 'undefined' ? false : readSound(),
  demoMode: false,
  toggleSound: () => {
    const next = !get().soundOn;
    try {
      window.localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      /* storage unavailable: keep in memory only */
    }
    set({ soundOn: next });
  },
  toggleDemo: () => set({ demoMode: !get().demoMode }),
}));
