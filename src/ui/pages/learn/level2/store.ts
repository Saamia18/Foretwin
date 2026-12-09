/** Level 2 shared state: the stream, what the learner has found, and the cleaning pipeline. */
import { create } from 'zustand';
import { buildSignal, cleaningScore, SIGNAL_SEED, type Fix, type Signal } from '../../../../learn/levels/signal';

let cache: Signal | null = null;
export const signal = () => (cache ??= buildSignal(SIGNAL_SEED));

/** What is at sample i: a gap, a spike (within 2 samples), or nothing. */
export function whatIsAt(sig: Signal, i: number): 'gap' | 'spike' | null {
  if (sig.gaps.some(([a, b]) => i >= a - 1 && i <= b + 1)) return 'gap';
  if (sig.spikes.some((s) => Math.abs(s - i) <= 2)) return 'spike';
  return null;
}

interface Level2State {
  cursor: number;
  found: { gap: boolean; spike: boolean };
  last: 'gap' | 'spike' | 'none' | null;
  pipeline: Fix[];
  setCursor: (i: number) => void;
  mark: (i?: number) => void;
  add: (f: Fix, at?: number) => void;
  move: (from: number, to: number) => void;
  remove: (i: number) => void;
  reduction: () => number;
}

export const useLevel2 = create<Level2State>((set, get) => ({
  cursor: 20, found: { gap: false, spike: false }, last: null, pipeline: [],
  setCursor: (cursor) => set({ cursor }),
  mark: (i) => {
    const at = i ?? get().cursor;
    const what = whatIsAt(signal(), at);
    set((s) => ({ cursor: at, last: what ?? 'none', found: what ? { ...s.found, [what]: true } : s.found }));
  },
  add: (f, at) => set((s) => {
    if (s.pipeline.includes(f)) return s;
    const p = [...s.pipeline];
    p.splice(at ?? p.length, 0, f);
    return { pipeline: p };
  }),
  move: (from, to) => set((s) => {
    if (to < 0 || to >= s.pipeline.length) return s;
    const p = [...s.pipeline];
    const [x] = p.splice(from, 1);
    p.splice(to, 0, x!);
    return { pipeline: p };
  }),
  remove: (i) => set((s) => ({ pipeline: s.pipeline.filter((_, k) => k !== i) })),
  reduction: () => cleaningScore(signal(), get().pipeline).reduction,
}));
