import { create } from 'zustand';

interface ShellState {
  demoMode: boolean;
}

/** Sound settings live in src/audio/settings.ts. */

export const useShell = create<ShellState>(() => ({
  demoMode: false,
}));
